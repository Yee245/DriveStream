// DriveStream v3.0 — PS Vita Blue Music App Edition
// Key Engine Upgrades:
// 1. Native HTTP Byte-Range streaming via sw.js (/drive-stream/:id) -> starts in <0.5s, zero whole-file Blob delay
// 2. Notification Bar Persistence -> Data-URI artwork (never blob:), explicit mediaSession.playbackState='playing', clean single-audio handoff
// 3. Responsive PS Vita 3D layered navigation (Mobile Portrait + Desktop Landscape)

const AUDIO_EXTS = new Set(['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'webm', 'alac', 'aiff']);
const COVER_REGEX = /^(cover|folder|album|front|artwork|thumb)\.(jpg|jpeg|png|webp)$/i;
const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0];
const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0],
  bass: [7, 4, 0, -1, 1],
  vocal: [-2, 1, 5, 4, 1],
  electronic: [6, 3, -1, 4, 5],
  lofi: [3, 2, 0, -3, -5]
};

const STORAGE_KEYS = {
  clientId: 'ds_pwa_client_id',
  token: 'ds_pwa_access_token',
  expiry: 'ds_pwa_token_expiry',
  favorites: 'ds_pwa_favorites',
  recent: 'ds_pwa_recent',
  pinned: 'ds_pwa_pinned'
};

const ICONS = {
  play: `<svg viewBox="0 0 24 24" class="svg-ico lg fill"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" class="svg-ico lg fill"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
  spinner: `<div class="vita-spinner"></div>`,
  heart: `<svg viewBox="0 0 24 24" class="svg-ico"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  heartFilled: `<svg viewBox="0 0 24 24" class="svg-ico fill"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" class="svg-ico"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
  noteLg: `<svg viewBox="0 0 24 24" class="svg-ico lg"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  noteXxl: `<svg viewBox="0 0 24 24" class="svg-ico xxl"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  repeat: `<svg viewBox="0 0 24 24" class="svg-ico"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
  repeatOne: `<svg viewBox="0 0 24 24" class="svg-ico"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>`
};

// Generate a default 256x256 Data-URI PNG for MediaSession notification artwork
// (Android/iOS notification bars reliably display Data-URIs, whereas blob: URLs often break notifications)
function buildDefaultArtworkDataUri() {
  try {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#071b4a');
    g.addColorStop(0.6, '#1552be');
    g.addColorStop(1, '#38bdf8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(104, 174, 24, 0, Math.PI * 2);
    ctx.arc(168, 152, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(118, 72, 14, 102);
    ctx.fillRect(182, 56, 14, 96);
    ctx.beginPath();
    ctx.moveTo(118, 72);
    ctx.lineTo(196, 54);
    ctx.lineTo(196, 74);
    ctx.lineTo(118, 92);
    ctx.closePath();
    ctx.fill();
    return c.toDataURL('image/png');
  } catch {
    return './icons/icon-192.png';
  }
}

const DEFAULT_ARTWORK_URI = buildDefaultArtworkDataUri();

const state = {
  mode: 'none',
  clientId: localStorage.getItem(STORAGE_KEYS.clientId) || '',
  accessToken: localStorage.getItem(STORAGE_KEYS.token) || '',
  tokenExpiry: Number(localStorage.getItem(STORAGE_KEYS.expiry) || 0),

  drilled: false,
  activeMenu: 'my-drive',
  currentFolderId: 'root',
  currentFolderName: 'Music',
  historyStack: [],
  recursive: false,
  searchQuery: '',
  sortBy: 'name-asc',

  folders: [],
  tracks: [],
  filteredTracks: [],
  currentCoverDataUri: null,

  queue: [],
  queueIndex: -1,
  currentTrack: null,
  isPlaying: false,
  shuffle: false,
  repeat: 'all', // default to list repeat so background listening flows naturally
  speedIndex: 1,
  playSeq: 0,
  prewarmedIds: new Set(),

  favorites: safeJsonParse(localStorage.getItem(STORAGE_KEYS.favorites), {}),
  recent: safeJsonParse(localStorage.getItem(STORAGE_KEYS.recent), []),
  pinned: safeJsonParse(localStorage.getItem(STORAGE_KEYS.pinned), []),

  imageDataUriCache: new Map(),
  fallbackBlobCache: new Map(),

  sleepMin: 0,
  sleepTimerId: null
};

const el = {
  stage: document.getElementById('vita-stage'),
  topbarTitle: document.getElementById('topbar-title'),
  connBadge: document.getElementById('conn-badge'),
  btnSearchToggle: document.getElementById('btn-search-toggle'),
  btnTopRefresh: document.getElementById('btn-top-refresh'),
  searchStrip: document.getElementById('search-strip'),
  searchInput: document.getElementById('search-input'),
  btnSearchClose: document.getElementById('btn-search-close'),

  menuRows: document.querySelectorAll('.menu-row'),
  localFilesInput: document.getElementById('local-files-input'),
  loadingStrip: document.getElementById('loading-strip'),
  loadingText: document.getElementById('loading-text'),

  browserView: document.getElementById('browser-view'),
  settingsView: document.getElementById('settings-view'),
  folderBar: document.getElementById('folder-bar'),
  folderStats: document.getElementById('folder-stats'),
  btnPlayAll: document.getElementById('btn-play-all'),
  btnShuffleFolder: document.getElementById('btn-shuffle-folder'),
  btnPinFolder: document.getElementById('btn-pin-folder'),
  foldersContainer: document.getElementById('folders-container'),
  tracksContainer: document.getElementById('tracks-container'),
  emptyState: document.getElementById('empty-state'),
  emptyText: document.getElementById('empty-text'),

  redirectUriInput: document.getElementById('redirect-uri-input'),
  btnCopyUri: document.getElementById('btn-copy-uri'),
  clientIdInput: document.getElementById('client-id-input'),
  btnSaveLogin: document.getElementById('btn-save-login'),
  btnLogout: document.getElementById('btn-logout'),
  folderUrlInput: document.getElementById('folder-url-input'),
  btnJumpFolder: document.getElementById('btn-jump-folder'),
  swStatusTag: document.getElementById('sw-status-tag'),
  chkEqMode: document.getElementById('chk-eq-mode'),
  eqControlsBox: document.getElementById('eq-controls-box'),
  eqPreset: document.getElementById('eq-preset'),
  eqSliders: document.querySelectorAll('.eq-bands input[type="range"]'),
  btnForceUpdate: document.getElementById('btn-force-update'),

  vitaNpTile: document.getElementById('vita-np-tile'),
  tileCover: document.getElementById('tile-cover'),
  tileEq: document.getElementById('tile-eq'),
  btnCornerBack: document.getElementById('btn-corner-back'),
  btnCornerMore: document.getElementById('btn-corner-more'),

  npScreen: document.getElementById('np-screen'),
  npArtSwipe: document.getElementById('np-art-swipe'),
  npArtBox: document.getElementById('np-art-box'),
  npArtReflect: document.getElementById('np-art-reflect'),
  npFolder: document.getElementById('np-folder'),
  npTitle: document.getElementById('np-title'),
  npTrackNum: document.getElementById('np-track-num'),
  npFmt: document.getElementById('np-fmt'),
  npTimeLabel: document.getElementById('np-time-label'),
  vitaProgressFill: document.getElementById('vita-progress-fill'),
  npSeek: document.getElementById('np-seek'),
  btnPrev: document.getElementById('btn-prev'),
  btnPlay: document.getElementById('btn-play'),
  btnNext: document.getElementById('btn-next'),
  btnNpFav: document.getElementById('btn-np-fav'),
  npFavIco: document.getElementById('np-fav-ico'),
  btnShuffle: document.getElementById('btn-shuffle'),
  btnRepeat: document.getElementById('btn-repeat'),
  npRepeatIco: document.getElementById('np-repeat-ico'),
  npRepeatLbl: document.getElementById('np-repeat-lbl'),
  btnNpQueue: document.getElementById('btn-np-queue'),
  btnNpBack: document.getElementById('btn-np-back'),

  optionsModal: document.getElementById('options-modal'),
  btnCloseOptions: document.getElementById('btn-close-options'),
  chkRecursive: document.getElementById('chk-recursive'),
  sortSelect: document.getElementById('sort-select'),
  btnOptQueue: document.getElementById('btn-opt-queue'),
  btnOptSpeed: document.getElementById('btn-opt-speed'),
  btnOptSleep: document.getElementById('btn-opt-sleep'),
  btnOptSettings: document.getElementById('btn-opt-settings'),

  queueModal: document.getElementById('queue-modal'),
  queueTitle: document.getElementById('queue-title'),
  btnClearQueue: document.getElementById('btn-clear-queue'),
  btnCloseQueue: document.getElementById('btn-close-queue'),
  queueList: document.getElementById('queue-list'),

  toast: document.getElementById('toast'),
  audio: document.getElementById('audio-el')
};

// Optional Web Audio EQ (opt-in)
let audioCtx = null;
let eqFilters = [];
function enableEqGraph() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  audioCtx = new Ctx();
  const src = audioCtx.createMediaElementSource(el.audio);
  const freqs = [60, 230, 910, 3600, 14000];
  eqFilters = freqs.map((f, i) => {
    const flt = audioCtx.createBiquadFilter();
    flt.type = i === 0 ? 'lowshelf' : i === freqs.length - 1 ? 'highshelf' : 'peaking';
    flt.frequency.value = f;
    flt.Q.value = 1.0;
    flt.gain.value = Number(el.eqSliders[i]?.value || 0);
    return flt;
  });
  let node = src;
  for (const flt of eqFilters) { node.connect(flt); node = flt; }
  node.connect(audioCtx.destination);
}

// ==========================================
// Utilities
// ==========================================
function safeJsonParse(raw, fb) {
  try { return raw ? JSON.parse(raw) : fb; } catch { return fb; }
}

let toastTimer = null;
function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2400);
}

function getExt(name) {
  const parts = (name || '').split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : '';
}

function cleanTitle(name) {
  return (name || '未命名曲目').replace(/\.[^/.]+$/, '');
}

function isAudio(name, mime = '') {
  if (mime && mime.startsWith('audio/')) return true;
  return AUDIO_EXTS.has(getExt(name));
}

function formatMMSS(sec) {
  if (!isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

function parseFolderId(raw) {
  if (!raw) return null;
  const s = raw.trim();
  const m = s.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(s)) return s;
  return null;
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getRedirectUri() {
  return window.location.origin + window.location.pathname;
}

// Sync OAuth token to Service Worker so /drive-stream/:id works in background
function syncTokenToSW() {
  if (!('serviceWorker' in navigator)) return;
  const send = (target) => {
    if (target && state.accessToken) {
      target.postMessage({ type: 'SET_TOKEN', token: state.accessToken });
    }
  };
  send(navigator.serviceWorker.controller);
  navigator.serviceWorker.ready.then((reg) => send(reg.active)).catch(() => {});
  updateSwStatus();
}

function isSwStreamingReady() {
  return Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller && state.accessToken);
}

function updateSwStatus() {
  if (!el.swStatusTag) return;
  el.swStatusTag.textContent = isSwStreamingReady() ? '即時串流就緒' : '等待啟用';
}

// Convert Drive image blob into a 256x256 Data URI PNG (safe for Android/iOS MediaSession notification!)
async function fetchImageAsDataUri(fileId) {
  if (state.imageDataUriCache.has(fileId)) return state.imageDataUriCache.get(fileId);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${state.accessToken}` } }
  );
  if (!res.ok) throw new Error('Image fetch failed');
  const blob = await res.blob();
  const dataUri = await blobToSquareDataUri(blob, 256);
  state.imageDataUriCache.set(fileId, dataUri);
  return dataUri;
}

function blobToSquareDataUri(blob, size = 256) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.85));
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

// ==========================================
// OAuth & Google Drive API v3
// ==========================================
function startGoogleLogin() {
  if (!state.clientId) {
    openSettingsView();
    showToast('請先填入 Google OAuth Client ID');
    return;
  }
  const params = new URLSearchParams({
    client_id: state.clientId,
    redirect_uri: getRedirectUri(),
    response_type: 'token',
    scope: 'https://www.googleapis.com/auth/drive.readonly',
    include_granted_scopes: 'true',
    prompt: 'consent'
  });
  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

function checkOAuthCallback() {
  if (!window.location.hash || !window.location.hash.includes('access_token=')) return false;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('access_token');
  const expiresIn = Number(params.get('expires_in') || 3500);
  if (token) {
    state.accessToken = token;
    state.tokenExpiry = Date.now() + (expiresIn - 120) * 1000;
    state.mode = 'drive';
    localStorage.setItem(STORAGE_KEYS.token, state.accessToken);
    localStorage.setItem(STORAGE_KEYS.expiry, String(state.tokenExpiry));
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return true;
  }
  return false;
}

async function driveJson(url) {
  if (!state.accessToken || Date.now() > state.tokenExpiry) {
    showToast('登入已過期，請重新登入 Google');
    openSettingsView();
    throw new Error('AUTH_EXPIRED');
  }
  const res = await fetch(url, { headers: { Authorization: `Bearer ${state.accessToken}` } });
  if (res.status === 401) {
    state.accessToken = '';
    localStorage.removeItem(STORAGE_KEYS.token);
    showToast('登入憑證已過期，請重新登入');
    openSettingsView();
    throw new Error('AUTH_401');
  }
  if (!res.ok) throw new Error(`Drive API (${res.status})`);
  return res.json();
}

async function driveQueryAll(q) {
  let files = [];
  let pageToken = '';
  let guard = 0;
  do {
    const params = new URLSearchParams({
      q,
      fields: 'nextPageToken, files(id, name, mimeType, size, modifiedTime)',
      pageSize: '200',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      orderBy: 'folder,name_natural'
    });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await driveJson(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
    if (Array.isArray(data.files)) files = files.concat(data.files);
    pageToken = data.nextPageToken || '';
    guard++;
  } while (pageToken && guard < 8);
  return files;
}

function mapTrack(file, folderName, coverFileId = null) {
  return {
    id: file.id,
    source: 'drive',
    name: file.name,
    title: cleanTitle(file.name),
    folderName: folderName || 'Google Drive',
    ext: getExt(file.name) || 'audio',
    size: Number(file.size || 0),
    modifiedTime: file.modifiedTime || '',
    coverFileId
  };
}

// ==========================================
// Vita Navigation & Views
// ==========================================
function setDrilled(isDrilled, title = 'Music') {
  state.drilled = isDrilled;
  el.stage.classList.toggle('drilled', isDrilled);
  el.topbarTitle.textContent = title;
  el.btnCornerBack.classList.toggle('hidden', !isDrilled && state.historyStack.length === 0);
}

function highlightMenu(action) {
  state.activeMenu = action;
  el.menuRows.forEach((r) => r.classList.toggle('active', r.dataset.action === action));
}

function setLoading(show, text = '正在讀取 Google Drive...') {
  el.loadingText.textContent = text;
  el.loadingStrip.classList.toggle('hidden', !show);
}

function openSettingsView() {
  highlightMenu('settings');
  el.browserView.classList.add('hidden');
  el.settingsView.classList.remove('hidden');
  state.historyStack = [{ type: 'settings', name: '連線與設定' }];
  setDrilled(true, '連線與設定');
}

function showBrowserView() {
  el.settingsView.classList.add('hidden');
  el.browserView.classList.remove('hidden');
}

async function openDriveFolder(folderId, folderName = null, pushHistory = true) {
  if (state.mode !== 'drive') {
    openSettingsView();
    showToast('請先連線 Google Drive 帳號');
    return;
  }
  showBrowserView();
  setLoading(true, '正在讀取資料夾...');
  try {
    if (!folderName) {
      if (folderId === 'root') folderName = '我的雲端硬碟';
      else {
        const meta = await driveJson(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name&supportsAllDrives=true`);
        folderName = meta.name || '資料夾';
      }
    }

    state.currentFolderId = folderId;
    state.currentFolderName = folderName;
    if (pushHistory) {
      const top = state.historyStack[state.historyStack.length - 1];
      if (!top || top.id !== folderId) {
        state.historyStack.push({ type: 'folder', id: folderId, name: folderName });
      }
    }
    setDrilled(true, folderName);

    const items = await driveQueryAll(`'${folderId}' in parents and trashed = false`);
    const folders = [];
    const tracks = [];
    let coverFile = null;

    for (const item of items) {
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        folders.push({ id: item.id, name: item.name, sub: 'Google Drive 資料夾' });
      } else if (isAudio(item.name, item.mimeType)) {
        tracks.push(mapTrack(item, folderName));
      } else if (item.mimeType?.startsWith('image/') && (!coverFile || COVER_REGEX.test(item.name))) {
        coverFile = item;
      }
    }

    if (state.recursive && folders.length > 0) {
      setLoading(true, `正在掃描 ${folders.length} 個子資料夾...`);
      for (const sub of folders.slice(0, 15)) {
        const subItems = await driveQueryAll(`'${sub.id}' in parents and trashed = false`);
        for (const si of subItems) {
          if (isAudio(si.name, si.mimeType)) tracks.push(mapTrack(si, sub.name, coverFile?.id || null));
        }
      }
    }

    if (coverFile) {
      tracks.forEach((t) => { if (!t.coverFileId) t.coverFileId = coverFile.id; });
      fetchImageAsDataUri(coverFile.id).then((uri) => { state.currentCoverDataUri = uri; }).catch(() => {});
    } else {
      state.currentCoverDataUri = null;
    }

    state.folders = folders;
    state.tracks = tracks;
    renderBrowser();
  } catch (err) {
    if (!err.message.startsWith('AUTH')) showToast(`讀取失敗：${err.message}`);
  } finally {
    setLoading(false);
  }
}

async function handleMenuAction(action) {
  highlightMenu(action);

  if (action === 'settings') {
    openSettingsView();
    return;
  }
  if (action === 'local') {
    el.localFilesInput.click();
    return;
  }

  showBrowserView();

  if (action === 'playlists') {
    state.historyStack = [{ type: 'menu', id: 'playlists', name: '播放目錄' }];
    state.currentFolderId = 'playlists';
    state.currentFolderName = '播放目錄';
    state.folders = state.pinned.map((p) => ({ id: p.id, name: p.name, sub: '已釘選資料夾' }));
    state.tracks = [];
    setDrilled(true, '播放目錄');
    renderBrowser();
    return;
  }

  if (action === 'favorites') {
    state.historyStack = [{ type: 'menu', id: 'favorites', name: '我的最愛' }];
    state.currentFolderId = 'favorites';
    state.currentFolderName = '我的最愛';
    state.folders = [];
    state.tracks = Object.values(state.favorites);
    setDrilled(true, '我的最愛');
    renderBrowser();
    return;
  }

  if (action === 'recent') {
    state.historyStack = [{ type: 'menu', id: 'recent', name: '最近播放' }];
    state.currentFolderId = 'recent';
    state.currentFolderName = '最近播放';
    state.folders = [];
    state.tracks = [...state.recent];
    setDrilled(true, '最近播放');
    renderBrowser();
    return;
  }

  if (state.mode !== 'drive') {
    openSettingsView();
    showToast('請先連線 Google Drive');
    return;
  }

  if (action === 'my-drive') {
    state.historyStack = [{ type: 'folder', id: 'root', name: '我的雲端硬碟' }];
    return openDriveFolder('root', '我的雲端硬碟', false);
  }

  setLoading(true, '正在載入音樂庫...');
  try {
    let q = '';
    let title = '';
    if (action === 'shared') { q = 'sharedWithMe = true and trashed = false'; title = '與我共用'; }
    else { q = "mimeType contains 'audio/' and trashed = false"; title = action === 'shuffle-all' ? '隨機播放 (全部)' : '所有歌曲'; }

    state.historyStack = [{ type: 'menu', id: action, name: title }];
    state.currentFolderId = action;
    state.currentFolderName = title;
    setDrilled(true, title);

    const items = await driveQueryAll(q);
    state.folders = items.filter((i) => i.mimeType === 'application/vnd.google-apps.folder').map((i) => ({ id: i.id, name: i.name, sub: '資料夾' }));
    state.tracks = items.filter((i) => isAudio(i.name, i.mimeType)).map((i) => mapTrack(i, title));
    renderBrowser();

    if (action === 'shuffle-all' && state.filteredTracks.length) {
      state.shuffle = true;
      el.btnShuffle.classList.add('active');
      playFromList(state.filteredTracks, Math.floor(Math.random() * state.filteredTracks.length));
      openNowPlaying();
    }
  } catch (err) {
    if (!err.message.startsWith('AUTH')) showToast(`載入失敗：${err.message}`);
  } finally {
    setLoading(false);
  }
}

async function handleLocalFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  let coverDataUri = null;
  const tracks = [];
  for (const f of files) {
    if (f.type.startsWith('image/') && !coverDataUri) {
      try { coverDataUri = await blobToSquareDataUri(f, 256); } catch {}
    } else if (isAudio(f.name, f.type)) {
      tracks.push({
        id: `local:${f.name}:${f.size}`,
        source: 'local',
        blobUrl: URL.createObjectURL(f),
        name: f.name,
        title: cleanTitle(f.name),
        folderName: '本機音訊',
        ext: getExt(f.name) || 'audio',
        size: f.size,
        modifiedTime: new Date(f.lastModified).toISOString(),
        coverDataUri: null
      });
    }
  }
  if (!tracks.length) return showToast('未找到支援的音訊檔案');
  if (coverDataUri) tracks.forEach((t) => (t.coverDataUri = coverDataUri));

  state.mode = 'local';
  state.folders = [];
  state.tracks = tracks;
  state.currentCoverDataUri = coverDataUri;
  state.currentFolderId = 'local';
  state.currentFolderName = '本機音訊';
  state.historyStack = [{ type: 'local', id: 'local', name: '本機音訊' }];
  updateConnBadge();
  showBrowserView();
  setDrilled(true, '本機音訊');
  renderBrowser();
  showToast(`已載入 ${tracks.length} 首本機樂曲`);
}

// ==========================================
// Render Lists
// ==========================================
function renderBrowser() {
  const q = state.searchQuery.trim().toLowerCase();
  const folders = q ? state.folders.filter((f) => f.name.toLowerCase().includes(q)) : state.folders;
  let tracks = q ? state.tracks.filter((t) => t.title.toLowerCase().includes(q)) : [...state.tracks];

  tracks.sort((a, b) => {
    if (state.sortBy === 'name-asc') return a.title.localeCompare(b.title, 'zh-Hant', { numeric: true });
    if (state.sortBy === 'name-desc') return b.title.localeCompare(a.title, 'zh-Hant', { numeric: true });
    return (b.modifiedTime || '').localeCompare(a.modifiedTime || '');
  });
  state.filteredTracks = tracks;

  const showBar = tracks.length > 0 || (state.mode === 'drive' && !['root', 'playlists', 'favorites', 'recent', 'shared', 'all-audio', 'shuffle-all'].includes(state.currentFolderId));
  el.folderBar.classList.toggle('hidden', !showBar);
  el.folderStats.textContent = `${tracks.length} 首樂曲${folders.length ? ` · ${folders.length} 個資料夾` : ''}`;

  const canPin = state.mode === 'drive' && !['root', 'playlists', 'favorites', 'recent', 'shared', 'all-audio', 'shuffle-all', 'local'].includes(state.currentFolderId);
  el.btnPinFolder.classList.toggle('hidden', !canPin);
  if (canPin) {
    el.btnPinFolder.classList.toggle('pinned', state.pinned.some((p) => p.id === state.currentFolderId));
  }

  // Render Folders (Vita Playlist Row style)
  el.foldersContainer.innerHTML = '';
  folders.forEach((f, idx) => {
    const btn = document.createElement('button');
    btn.className = 'vita-row folder-row';
    btn.style.animationDelay = `${Math.min(idx * 22, 240)}ms`;
    btn.innerHTML = `
      <div class="vita-folder-thumb">${ICONS.folder}</div>
      <div class="row-text">
        <div class="row-title">${escapeHtml(f.name)}</div>
        <div class="row-sub">${escapeHtml(f.sub || '資料夾')}</div>
      </div>
    `;
    btn.addEventListener('click', () => openDriveFolder(f.id, f.name, true));
    el.foldersContainer.appendChild(btn);
  });

  // Render Songs (Vita Teardrop Number Badge style)
  el.tracksContainer.innerHTML = '';
  tracks.forEach((t, idx) => {
    const isCur = state.currentTrack?.id === t.id;
    const isFav = Boolean(state.favorites[t.id]);
    const lossless = ['flac', 'wav', 'alac', 'aiff'].includes(t.ext);
    const numContent = isCur && state.isPlaying
      ? `<div class="wave-bars"><span></span><span></span><span></span></div>`
      : `${idx + 1}`;

    const row = document.createElement('div');
    row.className = `vita-row track-row${isCur ? ' playing' : ''}`;
    row.style.animationDelay = `${Math.min(idx * 18, 260)}ms`;
    row.innerHTML = `
      <div class="vita-leaf-badge">${numContent}</div>
      <div class="row-text">
        <div class="row-title">${escapeHtml(t.title)}</div>
        <div class="row-sub">
          <span class="fmt-pill${lossless ? ' lossless' : ''}">${escapeHtml(t.ext)}</span>
          <span>${escapeHtml(t.folderName)}</span>
        </div>
      </div>
      <button class="row-fav-btn${isFav ? ' fav' : ''}" aria-label="最愛">${isFav ? ICONS.heartFilled : ICONS.heart}</button>
    `;
    row.addEventListener('click', (e) => {
      if (e.target.closest('.row-fav-btn')) return;
      playFromList(tracks, idx);
    });
    row.querySelector('.row-fav-btn').addEventListener('click', () => toggleFav(t));
    el.tracksContainer.appendChild(row);
  });

  el.emptyState.classList.toggle('hidden', folders.length > 0 || tracks.length > 0);
}

function renderQueue() {
  el.queueTitle.textContent = `待播清單 (${state.queue.length})`;
  el.queueList.innerHTML = '';
  state.queue.forEach((t, i) => {
    const item = document.createElement('div');
    item.className = `q-item${i === state.queueIndex ? ' current' : ''}`;
    item.innerHTML = `<span>${i + 1}</span><span class="q-name">${escapeHtml(t.title)}</span>`;
    item.addEventListener('click', () => {
      state.queueIndex = i;
      playTrack(t);
    });
    el.queueList.appendChild(item);
  });
}

// ==========================================
// Native HTTP Range Streaming Playback Engine
// ==========================================
function playFromList(list, idx) {
  state.queue = [...list];
  state.queueIndex = idx;
  renderQueue();
  playTrack(state.queue[idx]);
}

function getStreamUrlForTrack(track) {
  if (track.source === 'local') return track.blobUrl;
  if (isSwStreamingReady()) {
    return `./drive-stream/${encodeURIComponent(track.id)}`;
  }
  return null;
}

async function fetchFallbackBlob(fileId) {
  if (state.fallbackBlobCache.has(fileId)) return state.fallbackBlobCache.get(fileId);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${state.accessToken}` } }
  );
  if (!res.ok) throw new Error(`下載失敗 (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  state.fallbackBlobCache.set(fileId, url);
  if (state.fallbackBlobCache.size > 3) {
    const oldest = state.fallbackBlobCache.keys().next().value;
    URL.revokeObjectURL(state.fallbackBlobCache.get(oldest));
    state.fallbackBlobCache.delete(oldest);
  }
  return url;
}

// Pre-warm TCP/HTTP range connection for the next track so switching is instantaneous
function prewarmNextTrack() {
  if (state.mode !== 'drive' || state.queue.length < 2) return;
  const nextIdx = getNextIndex(false);
  const next = state.queue[nextIdx];
  if (!next || next.source !== 'drive' || state.prewarmedIds.has(next.id)) return;
  state.prewarmedIds.add(next.id);

  if (isSwStreamingReady()) {
    // Warm up just the first 256KB via SW Range proxy so Google Drive edge caches & connection are hot
    fetch(`./drive-stream/${encodeURIComponent(next.id)}`, {
      headers: { Range: 'bytes=0-262143' }
    }).catch(() => {});
  } else {
    fetchFallbackBlob(next.id).catch(() => {});
  }
}

function playTrack(track) {
  if (!track) return;
  const seq = ++state.playSeq;
  state.currentTrack = track;

  el.vitaNpTile.classList.remove('hidden');
  el.npTitle.textContent = track.title;
  el.npFolder.textContent = track.folderName || 'Google Drive';
  el.npTrackNum.textContent = `${state.queueIndex + 1}`;
  el.npFmt.textContent = track.ext.toUpperCase();
  el.btnPlay.innerHTML = ICONS.spinner;
  updateFavUI();

  if (el.chkEqMode.checked) enableEqGraph();

  // Keep token fresh in SW before setting audio.src
  syncTokenToSW();

  const streamUrl = getStreamUrlForTrack(track);
  if (streamUrl) {
    // SYNCHRONOUS Range Streaming — starts immediately without awaiting full download!
    el.audio.src = streamUrl;
    el.audio.playbackRate = SPEEDS[state.speedIndex];
    const p = el.audio.play();
    afterPlayTriggered(track, p, seq);
  } else {
    // Fallback if SW hasn't claimed page yet on very first load
    fetchFallbackBlob(track.id)
      .then((blobUrl) => {
        if (seq !== state.playSeq) return;
        el.audio.src = blobUrl;
        el.audio.playbackRate = SPEEDS[state.speedIndex];
        const p = el.audio.play();
        afterPlayTriggered(track, p, seq);
      })
      .catch((err) => {
        if (seq !== state.playSeq) return;
        state.isPlaying = false;
        el.btnPlay.innerHTML = ICONS.play;
        showToast(`無法播放：${err.message}`);
      });
  }
}

function afterPlayTriggered(track, playPromise, seq) {
  // Immediately set MediaSession metadata with guaranteed Data-URI artwork
  const cachedArt = track.coverDataUri || state.currentCoverDataUri || (track.coverFileId ? state.imageDataUriCache.get(track.coverFileId) : null);
  applyArtwork(cachedArt);
  updateMediaSession(track, cachedArt || DEFAULT_ARTWORK_URI);

  if (!cachedArt && track.coverFileId && state.mode === 'drive') {
    fetchImageAsDataUri(track.coverFileId)
      .then((uri) => {
        if (seq !== state.playSeq) return;
        applyArtwork(uri);
        updateMediaSession(track, uri);
      })
      .catch(() => {});
  }

  Promise.resolve(playPromise)
    .then(() => {
      if (seq !== state.playSeq) return;
      state.isPlaying = true;
      el.btnPlay.innerHTML = ICONS.pause;
      el.tileEq.classList.remove('paused');

      // Explicitly force notification bar to stay alive in 'playing' state!
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }

      state.recent = [track, ...state.recent.filter((x) => x.id !== track.id)].slice(0, 40);
      localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(state.recent));
      renderBrowser();
      renderQueue();
    })
    .catch((err) => {
      if (seq !== state.playSeq) return;
      state.isPlaying = false;
      el.btnPlay.innerHTML = ICONS.play;
      el.tileEq.classList.add('paused');
      showToast(`播放受阻：${err.message}`);
    });
}

function applyArtwork(dataUri) {
  if (dataUri) {
    el.npArtBox.innerHTML = `<img src="${dataUri}" alt="cover" />`;
    el.npArtReflect.style.backgroundImage = `url("${dataUri}")`;
    el.tileCover.innerHTML = `<img src="${dataUri}" alt="cover" />`;
  } else {
    el.npArtBox.innerHTML = ICONS.noteXxl;
    el.npArtReflect.style.backgroundImage = '';
    el.tileCover.innerHTML = ICONS.noteLg;
  }
}

function getNextIndex(auto = false) {
  if (!state.queue.length) return -1;
  if (auto && state.repeat === 'one') return state.queueIndex;
  if (state.shuffle) {
    if (state.queue.length === 1) return 0;
    let r = state.queueIndex;
    while (r === state.queueIndex) r = Math.floor(Math.random() * state.queue.length);
    return r;
  }
  const next = state.queueIndex + 1;
  if (next < state.queue.length) return next;
  return state.repeat === 'all' ? 0 : -1;
}

function playNext(auto = false) {
  const idx = getNextIndex(auto);
  if (idx < 0) {
    state.isPlaying = false;
    el.btnPlay.innerHTML = ICONS.play;
    el.tileEq.classList.add('paused');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    return;
  }
  state.queueIndex = idx;
  playTrack(state.queue[idx]);
}

function playPrev() {
  if (!state.queue.length) return;
  if (el.audio.currentTime > 3) { el.audio.currentTime = 0; return; }
  state.queueIndex = state.queueIndex > 0 ? state.queueIndex - 1 : state.queue.length - 1;
  playTrack(state.queue[state.queueIndex]);
}

function togglePlay() {
  if (!state.currentTrack) return;
  if (el.audio.paused) {
    el.audio.play().catch(() => {});
  } else {
    el.audio.pause();
  }
}

function updateMediaSession(track, artDataUri) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.folderName || 'Google Drive',
      album: 'DriveStream',
      artwork: [
        { src: artDataUri || DEFAULT_ARTWORK_URI, sizes: '256x256', type: 'image/png' }
      ]
    });
    navigator.mediaSession.setActionHandler('play', togglePlay);
    navigator.mediaSession.setActionHandler('pause', togglePlay);
    navigator.mediaSession.setActionHandler('previoustrack', playPrev);
    navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime != null && isFinite(el.audio.duration)) {
        el.audio.currentTime = details.seekTime;
        syncMediaPosition();
      }
    });
  } catch {}
}

function syncMediaPosition() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
  if (!isFinite(el.audio.duration) || el.audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: el.audio.duration,
      playbackRate: el.audio.playbackRate || 1,
      position: Math.min(el.audio.currentTime, el.audio.duration)
    });
  } catch {}
}

// ==========================================
// UI Helpers
// ==========================================
function openNowPlaying() {
  el.npScreen.classList.add('open');
  el.npScreen.setAttribute('aria-hidden', 'false');
}

function closeNowPlaying() {
  el.npScreen.classList.remove('open');
  el.npScreen.setAttribute('aria-hidden', 'true');
}

function updateConnBadge() {
  if (state.mode === 'drive') {
    el.connBadge.textContent = 'Google Drive 已連線';
    el.connBadge.className = 'conn-badge connected';
    el.btnLogout.classList.remove('hidden');
  } else if (state.mode === 'local') {
    el.connBadge.textContent = '本機音訊模式';
    el.connBadge.className = 'conn-badge connected';
    el.btnLogout.classList.add('hidden');
  } else {
    el.connBadge.textContent = '尚未連線';
    el.connBadge.className = 'conn-badge';
    el.btnLogout.classList.add('hidden');
  }
}

function toggleFav(track) {
  if (!track) return;
  if (state.favorites[track.id]) {
    delete state.favorites[track.id];
    showToast('已從我的最愛移除');
  } else {
    state.favorites[track.id] = { ...track };
    showToast('已加入我的最愛');
  }
  localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(state.favorites));
  updateFavUI();
  renderBrowser();
}

function updateFavUI() {
  const isFav = state.currentTrack && Boolean(state.favorites[state.currentTrack.id]);
  el.npFavIco.innerHTML = isFav ? ICONS.heartFilled : ICONS.heart;
  el.btnNpFav.classList.toggle('active', isFav);
}

function updateRepeatUI() {
  el.npRepeatIco.innerHTML = state.repeat === 'one' ? ICONS.repeatOne : ICONS.repeat;
  el.btnRepeat.classList.toggle('active', state.repeat !== 'off');
  el.npRepeatLbl.textContent = { off: '不重複', all: '全部重複', one: '單曲重複' }[state.repeat];
}

// ==========================================
// Event Bindings & Boot
// ==========================================
function bindEvents() {
  el.btnPlay.innerHTML = ICONS.play;
  updateFavUI();
  updateRepeatUI();

  el.menuRows.forEach((row) => {
    row.addEventListener('click', () => handleMenuAction(row.dataset.action));
  });

  // Bottom-left Vita Back Bubble
  el.btnCornerBack.addEventListener('click', () => {
    if (state.historyStack.length > 1) {
      state.historyStack.pop();
      const prev = state.historyStack[state.historyStack.length - 1];
      if (prev.type === 'folder') openDriveFolder(prev.id, prev.name, false);
      else if (prev.type === 'menu') handleMenuAction(prev.id);
    } else {
      state.historyStack = [];
      setDrilled(false, 'Music');
    }
  });

  // Search & Refresh
  el.btnSearchToggle.addEventListener('click', () => {
    el.searchStrip.classList.toggle('hidden');
    if (!el.searchStrip.classList.contains('hidden')) el.searchInput.focus();
  });
  el.btnSearchClose.addEventListener('click', () => {
    state.searchQuery = '';
    el.searchInput.value = '';
    el.searchStrip.classList.add('hidden');
    renderBrowser();
  });
  el.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderBrowser();
  });
  el.btnTopRefresh.addEventListener('click', () => {
    if (state.mode === 'drive' && state.drilled && state.activeMenu !== 'settings') {
      openDriveFolder(state.currentFolderId, state.currentFolderName, false);
    }
  });

  // Folder bar actions
  el.btnPlayAll.addEventListener('click', () => {
    if (!state.filteredTracks.length) return;
    state.shuffle = false;
    el.btnShuffle.classList.remove('active');
    playFromList(state.filteredTracks, 0);
  });
  el.btnShuffleFolder.addEventListener('click', () => {
    if (!state.filteredTracks.length) return;
    state.shuffle = true;
    el.btnShuffle.classList.add('active');
    playFromList(state.filteredTracks, Math.floor(Math.random() * state.filteredTracks.length));
  });
  el.btnPinFolder.addEventListener('click', () => {
    const exists = state.pinned.some((p) => p.id === state.currentFolderId);
    if (exists) {
      state.pinned = state.pinned.filter((p) => p.id !== state.currentFolderId);
      showToast('已從播放目錄移除');
    } else {
      state.pinned.push({ id: state.currentFolderId, name: state.currentFolderName });
      showToast('已釘選到播放目錄');
    }
    localStorage.setItem(STORAGE_KEYS.pinned, JSON.stringify(state.pinned));
    el.btnPinFolder.classList.toggle('pinned', !exists);
  });

  el.localFilesInput.addEventListener('change', (e) => handleLocalFiles(e.target.files));

  // Settings
  el.redirectUriInput.value = getRedirectUri();
  el.clientIdInput.value = state.clientId;
  el.btnCopyUri.addEventListener('click', async () => {
    await navigator.clipboard.writeText(el.redirectUriInput.value);
    showToast('已複製重新導向 URI');
  });
  el.btnSaveLogin.addEventListener('click', () => {
    const cid = el.clientIdInput.value.trim();
    if (!cid) return showToast('請先填入 Client ID');
    state.clientId = cid;
    localStorage.setItem(STORAGE_KEYS.clientId, cid);
    startGoogleLogin();
  });
  el.btnLogout.addEventListener('click', () => {
    state.accessToken = '';
    state.tokenExpiry = 0;
    state.mode = 'none';
    localStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.expiry);
    updateConnBadge();
    showToast('已登出 Google Drive');
  });
  el.btnJumpFolder.addEventListener('click', () => {
    const id = parseFolderId(el.folderUrlInput.value);
    if (!id) return showToast('請貼上正確的 Google Drive 資料夾連結');
    el.folderUrlInput.value = '';
    openDriveFolder(id, null, true);
  });

  el.chkEqMode.addEventListener('change', (e) => {
    el.eqControlsBox.classList.toggle('hidden', !e.target.checked);
    if (e.target.checked) {
      enableEqGraph();
      showToast('已啟用 5 段等化器');
    }
  });
  el.eqPreset.addEventListener('change', (e) => {
    const vals = EQ_PRESETS[e.target.value] || EQ_PRESETS.flat;
    vals.forEach((v, i) => {
      el.eqSliders[i].value = v;
      if (eqFilters[i]) eqFilters[i].gain.value = v;
    });
  });
  el.eqSliders.forEach((s) => {
    s.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.band);
      if (eqFilters[idx]) eqFilters[idx].gain.value = Number(e.target.value);
    });
  });

  el.btnForceUpdate.addEventListener('click', async () => {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    showToast('已清除快取，重新載入中...');
    setTimeout(() => window.location.reload(), 500);
  });

  // Floating Tile & Now Playing controls
  el.vitaNpTile.addEventListener('click', openNowPlaying);
  el.btnNpBack.addEventListener('click', closeNowPlaying);
  el.btnPlay.addEventListener('click', togglePlay);
  el.btnNext.addEventListener('click', () => playNext(false));
  el.btnPrev.addEventListener('click', playPrev);
  el.btnNpFav.addEventListener('click', () => toggleFav(state.currentTrack));

  el.btnShuffle.addEventListener('click', () => {
    state.shuffle = !state.shuffle;
    el.btnShuffle.classList.toggle('active', state.shuffle);
    showToast(state.shuffle ? '已開啟隨機播放' : '已關閉隨機播放');
  });
  el.btnRepeat.addEventListener('click', () => {
    const seq = ['off', 'all', 'one'];
    state.repeat = seq[(seq.indexOf(state.repeat) + 1) % 3];
    updateRepeatUI();
  });

  // Options (...) corner bubble
  const closeOpts = () => el.optionsModal.classList.add('hidden');
  el.btnCornerMore.addEventListener('click', () => el.optionsModal.classList.remove('hidden'));
  el.btnCloseOptions.addEventListener('click', closeOpts);
  el.optionsModal.addEventListener('click', (e) => { if (e.target === el.optionsModal) closeOpts(); });

  el.chkRecursive.addEventListener('change', (e) => {
    state.recursive = e.target.checked;
    closeOpts();
    if (state.mode === 'drive' && state.drilled) {
      openDriveFolder(state.currentFolderId, state.currentFolderName, false);
    }
  });
  el.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderBrowser();
  });
  el.btnOptQueue.addEventListener('click', () => { closeOpts(); el.queueModal.classList.remove('hidden'); });
  el.btnNpQueue.addEventListener('click', () => el.queueModal.classList.remove('hidden'));
  el.btnCloseQueue.addEventListener('click', () => el.queueModal.classList.add('hidden'));
  el.queueModal.addEventListener('click', (e) => { if (e.target === el.queueModal) el.queueModal.classList.add('hidden'); });
  el.btnClearQueue.addEventListener('click', () => {
    state.queue = state.currentTrack ? [state.currentTrack] : [];
    state.queueIndex = state.currentTrack ? 0 : -1;
    renderQueue();
  });

  el.btnOptSpeed.addEventListener('click', () => {
    state.speedIndex = (state.speedIndex + 1) % SPEEDS.length;
    const r = SPEEDS[state.speedIndex];
    el.audio.playbackRate = r;
    el.btnOptSpeed.textContent = `播放速度：${r}x`;
    syncMediaPosition();
  });

  el.btnOptSleep.addEventListener('click', () => {
    const mins = [0, 15, 30, 60];
    state.sleepMin = mins[(mins.indexOf(state.sleepMin) + 1) % mins.length];
    clearTimeout(state.sleepTimerId);
    if (!state.sleepMin) {
      el.btnOptSleep.textContent = '睡眠定時器：關閉';
      showToast('已關閉睡眠定時');
    } else {
      el.btnOptSleep.textContent = `睡眠定時器：${state.sleepMin} 分鐘`;
      showToast(`${state.sleepMin} 分鐘後自動暫停`);
      state.sleepTimerId = setTimeout(() => {
        el.audio.pause();
        el.btnOptSleep.textContent = '睡眠定時器：關閉';
      }, state.sleepMin * 60000);
    }
  });

  el.btnOptSettings.addEventListener('click', () => { closeOpts(); openSettingsView(); });

  // Audio Element Events (keeps Notification Bar & UI 100% synced)
  let seeking = false;
  el.npSeek.addEventListener('touchstart', () => (seeking = true), { passive: true });
  el.npSeek.addEventListener('mousedown', () => (seeking = true));
  el.npSeek.addEventListener('input', () => {
    const pct = el.npSeek.value / 10;
    el.vitaProgressFill.style.width = `${pct}%`;
    if (el.audio.duration) {
      el.npTimeLabel.textContent = `${formatMMSS((pct / 100) * el.audio.duration)} / ${formatMMSS(el.audio.duration)}`;
    }
  });
  el.npSeek.addEventListener('change', () => {
    if (el.audio.duration) el.audio.currentTime = (el.npSeek.value / 1000) * el.audio.duration;
    seeking = false;
    syncMediaPosition();
  });

  el.audio.addEventListener('playing', () => {
    state.isPlaying = true;
    el.btnPlay.innerHTML = ICONS.pause;
    el.tileEq.classList.remove('paused');
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
      if (state.currentTrack) {
        const cachedArt = state.currentTrack.coverDataUri || state.currentCoverDataUri || (state.currentTrack.coverFileId ? state.imageDataUriCache.get(state.currentTrack.coverFileId) : null);
        updateMediaSession(state.currentTrack, cachedArt || DEFAULT_ARTWORK_URI);
      }
      syncMediaPosition();
    }
  });

  el.audio.addEventListener('pause', () => {
    state.isPlaying = false;
    el.btnPlay.innerHTML = ICONS.play;
    el.tileEq.classList.add('paused');
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'paused';
    }
  });

  el.audio.addEventListener('loadedmetadata', syncMediaPosition);

  el.audio.addEventListener('timeupdate', () => {
    if (seeking || !el.audio.duration) return;
    const pct = (el.audio.currentTime / el.audio.duration) * 100;
    el.vitaProgressFill.style.width = `${pct}%`;
    el.npSeek.value = Math.floor(pct * 10);
    el.npTimeLabel.textContent = `${formatMMSS(el.audio.currentTime)} / ${formatMMSS(el.audio.duration)}`;

    if (el.audio.duration - el.audio.currentTime < 35) {
      prewarmNextTrack();
    }
  });

  el.audio.addEventListener('ended', () => {
    playNext(true);
  });

  // Swipe Left/Right on Album Cover to Skip
  let sx = 0, sy = 0;
  el.npArtSwipe.addEventListener('touchstart', (e) => {
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive: true });
  el.npArtSwipe.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) playNext(false);
      else playPrev();
    } else if (dy > 85 && Math.abs(dy) > Math.abs(dx)) {
      closeNowPlaying();
    }
  }, { passive: true });

  // Desktop keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.code === 'ArrowRight') playNext(false);
    else if (e.code === 'ArrowLeft') playPrev();
    else if (e.code === 'Escape') closeNowPlaying();
  });
}

async function boot() {
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      reg.update().catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        syncTokenToSW();
      });
    } catch {}
  }

  bindEvents();
  const justLoggedIn = checkOAuthCallback();

  if (state.accessToken && state.tokenExpiry && Date.now() < state.tokenExpiry) {
    state.mode = 'drive';
    updateConnBadge();
    syncTokenToSW();
    if (justLoggedIn) showToast('已成功連線 Google Drive');
    // On desktop wide screens, auto-open My Drive in the right pane; on mobile, show clean Vita root menu
    if (window.innerWidth >= 820) {
      handleMenuAction('my-drive');
    }
  } else {
    updateConnBadge();
    if (window.innerWidth >= 820) {
      openSettingsView();
    }
  }
}

boot();
