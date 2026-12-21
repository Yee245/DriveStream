// DriveStream Service Worker v3.1
// Reliable HTTP Byte-Range Streaming Proxy for Google Drive audio with MIME-type normalization

const CACHE_NAME = 'drivestream-vita-v3.1';
const TOKEN_CACHE = 'drivestream-auth-v3.1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

const EXT_TO_MIME = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  webm: 'audio/webm',
  aiff: 'audio/aiff',
  alac: 'audio/mp4'
};

let cachedAccessToken = '';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== TOKEN_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'SET_TOKEN' && typeof data.token === 'string') {
    cachedAccessToken = data.token;
    caches.open(TOKEN_CACHE).then((c) => {
      c.put('/__ds_token__', new Response(data.token));
    }).catch(() => {});
  }
});

async function getToken(urlToken = '') {
  if (urlToken) {
    cachedAccessToken = urlToken;
    return urlToken;
  }
  if (cachedAccessToken) return cachedAccessToken;
  try {
    const c = await caches.open(TOKEN_CACHE);
    const res = await c.match('/__ds_token__');
    if (res) {
      cachedAccessToken = await res.text();
      return cachedAccessToken;
    }
  } catch {}
  return '';
}

async function handleDriveStream(request, fileId, url) {
  const urlToken = url.searchParams.get('t') || '';
  const ext = (url.searchParams.get('ext') || '').toLowerCase();
  const token = await getToken(urlToken);
  if (!token) {
    return new Response('Unauthorized', { status: 401 });
  }

  const headers = new Headers();
  headers.set('Authorization', `Bearer ${token}`);
  const range = request.headers.get('Range');
  if (range) {
    headers.set('Range', range);
  }

  const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
  const upstream = await fetch(driveUrl, {
    method: 'GET',
    headers,
    mode: 'cors',
    credentials: 'omit',
    redirect: 'follow'
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new Response(upstream.body, { status: upstream.status });
  }

  const respHeaders = new Headers();
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
    const val = upstream.headers.get(h);
    if (val) respHeaders.set(h, val);
  }

  // Normalize Content-Type when Google Drive returns application/octet-stream or missing MIME
  const ct = (respHeaders.get('content-type') || '').toLowerCase();
  if (!ct || ct.includes('octet-stream') || ct.includes('text/plain')) {
    respHeaders.set('content-type', EXT_TO_MIME[ext] || 'audio/mpeg');
  }
  if (!respHeaders.has('accept-ranges')) {
    respHeaders.set('accept-ranges', 'bytes');
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Virtual same-origin HTTP Range streaming endpoint for Google Drive audio
  const streamIdx = url.pathname.indexOf('/drive-stream/');
  if (streamIdx !== -1 && url.origin === self.location.origin) {
    const fileId = url.pathname.slice(streamIdx + '/drive-stream/'.length).split('/')[0];
    if (fileId) {
      event.respondWith(handleDriveStream(event.request, fileId, url));
      return;
    }
  }

  // Bypass direct Google API / OAuth calls
  if (url.hostname.includes('googleapis.com') || url.hostname.includes('google.com')) {
    return;
  }

  // Network-first for app shell so GitHub Pages updates apply immediately
  if (event.request.method === 'GET' && url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
  }
});
