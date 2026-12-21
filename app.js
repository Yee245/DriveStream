// DriveStream Mobile PWA v2.0
// Minimalist Midnight-Blue UI + Zero-Emoji SVG Icons + Background Continuous Playback Engine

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

// Reusable Minimalist SVG Icon Library (Zero Emojis)
const ICONS = {
  play: `<svg viewBox="0 0 24 24" class="svg-ico fill"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  playLg: `<svg viewBox="0 0 24 24" class="svg-ico lg fill"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" class="svg-ico fill"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
  pauseLg: `<svg viewBox="0 0 24 24" class="svg-ico lg fill"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" class="svg-ico sm"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  heartFilled: `<svg viewBox="0 0 24 24" class="svg-ico sm fill"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" class="svg-ico"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
  note: `<svg viewBox="0 0 24 24" class="svg-ico accent"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  noteXl: `<svg viewBox="0 0 24 24" class="svg-ico xl accent"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  noteXxl: `<svg viewBox="0 0 24 24" class="svg-ico xxl accent"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
  repeat: `<svg viewBox="0 0 24 24" class="svg-ico"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
  repeatOne: `<svg viewBox="0 0 24 24" class="svg-ico"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>`,
  spinner: `<div class="spinner"></div>`
};

// Tiny 0.5-second silent PCM WAV Data URI to keep iOS/Android OS Audio Session alive
// while fetching the next track from Google Drive in the background.
function buildSilentWavUrl() {
  const sampleRate = 8000;
  const numSamples = 4000; // 0.5s
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

const SILENT_BRIDGE_URL = buildSilentWavUrl();

const state = {
  mode: 'none',
  clientId: localStorage.getItem(STORAGE_KEYS.clientId) || '',
  accessToken: localStorage.getItem(STORAGE_KEYS.token) || '',
  tokenExpiry: Number(localStorage.getItem(STORAGE_KEYS.expiry) || 0),

  activeTab: 'drive',
  favSubTab: 'fav',
  currentFolderId: 'root',
  currentFolderName: '我的雲端硬碟',
  historyStack: [{ id: 'root', name: '我的雲端硬碟', type: 'folder' }],
  recursive: false,
  searchQuery: '',
  sortBy: 'name-asc',

  folders: [],
  tracks: [],
  filteredTracks: [],
  currentCoverUrl: null,

  queue: [],
  queueIndex: -1,
  currentTrack: null,
  isPlaying: false,
  isBridging: false, // true while silent bridge holds OS audio session open
  shuffle: false,
  repeat: 'off', // 'off' | 'all' | 'one'
  speedIndex: 1,
  playRequestId: 0,

  favorites: safeJsonParse(localStorage.getItem(STORAGE_KEYS.favorites), {}),
  recent: safeJsonParse(localStorage.getItem(STORAGE_KEYS.recent), []),
  pinned: safeJsonParse(localStorage.getItem(STORAGE_KEYS.pinned), []),

  audioCache: new Map(), // LRU max 5
  inflightFetches: new Map(), // dedupe concurrent track fetches
  imageCache: new Map(),

  sleepMin: 0,
  sleepTimerId: null
};

const el = {
  btnBack: document.getElementById('btn-back'),
  pageTitle: document.getElementById('page-title'),
  connPill: document.getElementById('conn-pill'),
  btnToggleSearch: document.getElementById('btn-toggle-search'),
  btnRefresh: document.getElementById('btn-refresh'),
  searchBar: document.getElementById('search-bar'),
  searchInput: document.getElementById('search-input'),
  btnClearSearch: document.getElementById('btn-clear-search'),

  tabs: {
    drive: document.getElementById('tab-drive'),
    library: document.getElementById('tab-library'),
    favorites: document.getElementById('tab-favorites'),
    settings: document.getElementById('tab-settings')
  },

  welcomeCard: document.getElementById('welcome-card'),
  btnWelcomeConnect: document.getElementById('btn-welcome-connect'),
  btnWelcomeLocal: document.getElementById('btn-welcome-local'),
  driveJumpBar: document.getElementById('drive-jump-bar'),
  folderUrlInput: document.getElementById('folder-url-input'),
  btnJumpFolder: document.getElementById('btn-jump-folder'),

  folderHero: document.getElementById('folder-hero'),
  heroCover: document.getElementById('hero-cover'),
  heroLabel: document.getElementById('hero-label'),
  heroName: document.getElementById('hero-name'),
  heroStats: document.getElementById('hero-stats'),
  btnPlayAll: document.getElementById('btn-play-all'),
  btnShuffleAll: document.getElementById('btn-shuffle-all'),
  btnPinFolder: document.getElementById('btn-pin-folder'),
  chkRecursive: document.getElementById('chk-recursive'),

  loadingBox: document.getElementById('loading-box'),
  loadingText: document.getElementById('loading-text'),
  foldersWrap: document.getElementById('folders-wrap'),
  folderList: document.getElementById('folder-list'),
  tracksWrap: document.getElementById('tracks-wrap'),
  sortSelect: document.getElementById('sort-select'),
  trackList: document.getElementById('track-list'),
  emptyBox: document.getElementById('empty-box'),
  emptyMsg: document.getElementById('empty-msg'),

  pinnedList: document.getElementById('pinned-list'),
  favTrackList: document.getElementById('fav-track-list'),

  redirectUriInput: document.getElementById('redirect-uri-input'),
  btnCopyUri: document.getElementById('btn-copy-uri'),
  clientIdInput: document.getElementById('client-id-input'),
  btnSaveLogin: document.getElementById('btn-save-login'),
  btnLogout: document.getElementById('btn-logout'),
  chkEqMode: document.getElementById('chk-eq-mode'),
  eqControlsBox: document.getElementById('eq-controls-box'),
  eqPreset: document.getElementById('eq-preset'),
  eqSliders: document.querySelectorAll('.eq-bands input[type="range"]'),
  btnPickLocal: document.getElementById('btn-pick-local'),
  localFilesInput: document.getElementById('local-files-input'),
  btnForceUpdate: document.getElementById('btn-force-update'),

  miniPlayer: document.getElementById('mini-player'),
  miniProgressFill: document.getElementById('mini-progress-fill'),
  miniOpenArea: document.getElementById('mini-open-area'),
  miniCover: document.getElementById('mini-cover'),
  miniTitle: document.getElementById('mini-title'),
  miniSub: document.getElementById('mini-sub'),
  btnMiniPlay: document.getElementById('btn-mini-play'),
  btnMiniNext: document.getElementById('btn-mini-next'),

  npSheet: document.getElementById('now-playing-sheet'),
  npBackdrop: document.getElementById('np-backdrop'),
  btnNpClose: document.getElementById('btn-np-close'),
  npFolderLabel: document.getElementById('np-folder-label'),
  btnNpQueue: document.getElementById('btn-np-queue'),
  npArtBox: document.getElementById('np-art-box'),
  npTitle: document.getElementById('np-title'),
  npArtist: document.getElementById('np-artist'),
  npFmtBadge: document.getElementById('np-fmt-badge'),
  btnNpFav: document.getElementById('btn-np-fav'),
  npSeek: document.getElementById('np-seek'),
  npTimeCur: document.getElementById('np-time-cur'),
  npTimeTot: document.getElementById('np-time-tot'),
  btnShuffle: document.getElementById('btn-shuffle'),
  btnPrev: document.getElementById('btn-prev'),
  btnPlay: document.getElementById('btn-play'),
  btnNext: document.getElementById('btn-next'),
  btnRepeat: document.getElementById('btn-repeat'),
  btnSpeed: document.getElementById('btn-speed'),
  btnSleep: document.getElementById('btn-sleep'),
  sleepLabel: document.getElementById('sleep-label'),
  btnOpenQueue2: document.getElementById('btn-open-queue-2'),

  queueModal: document.getElementById('queue-modal'),
  queueTitle: document.getElementById('queue-title'),
  btnClearQueue: document.getElementById('btn-clear-queue'),
  btnCloseQueue: document.getElementById('btn-close-queue'),
  queueList: document.getElementById('queue-list'),

  toast: document.getElementById('toast'),
  audio: document.getElementById('audio-el')
};

// Optional Web Audio EQ (kept off by default so iOS/Android background playback stays pure native)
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
// Helpers
// ==========================================
function safeJsonParse(raw, fallback) {
  try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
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

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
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

function setPlayIcons(mode) {
  // mode: 'play' | 'pause' | 'loading'
  if (mode === 'loading') {
    el.btnPlay.innerHTML = ICONS.spinner;
    el.btnMiniPlay.innerHTML = ICONS.spinner;
  } else if (mode === 'pause') {
    el.btnPlay.innerHTML = ICONS.pauseLg;
    el.btnMiniPlay.innerHTML = ICONS.pause;
  } else {
    el.btnPlay.innerHTML = ICONS.playLg;
    el.btnMiniPlay.innerHTML = ICONS.play;
  }
}

// ==========================================
// OAuth 2.0 & Google Drive API v3
// ==========================================
function startGoogleLogin() {
  if (!state.clientId) {
    switchTab('settings');
    showToast('請先在設定頁填入 Google OAuth Client ID');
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
    switchTab('settings');
    throw new Error('AUTH_EXPIRED');
  }
  const res = await fetch(url, { headers: { Authorization: `Bearer ${state.accessToken}` } });
  if (res.status === 401) {
    state.accessToken = '';
    localStorage.removeItem(STORAGE_KEYS.token);
    showToast('憑證已過期，請重新登入');
    switchTab('settings');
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

async function fetchDriveBlob(fileId, cacheMap, maxSize = 5) {
  if (cacheMap.has(fileId)) return cacheMap.get(fileId);
  if (cacheMap === state.audioCache && state.inflightFetches.has(fileId)) {
    return state.inflightFetches.get(fileId);
  }

  const task = (async () => {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${state.accessToken}` } }
    );
    if (!res.ok) throw new Error(`下載失敗 (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    cacheMap.set(fileId, url);

    if (cacheMap.size > maxSize) {
      for (const key of cacheMap.keys()) {
        if (key !== state.currentTrack?.id) {
          URL.revokeObjectURL(cacheMap.get(key));
          cacheMap.delete(key);
          break;
        }
      }
    }
    return url;
  })();

  if (cacheMap === state.audioCache) {
    state.inflightFetches.set(fileId, task);
    task.finally(() => state.inflightFetches.delete(fileId));
  }
  return task;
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
// Drive Views & Local Files
// ==========================================
function setLoading(show, msg = '正在讀取資料夾...') {
  el.loadingText.textContent = msg;
  el.loadingBox.classList.toggle('hidden', !show);
}

async function openDriveFolder(folderId, folderName = null, pushHistory = true) {
  if (state.mode !== 'drive') { switchTab('settings'); return; }
  switchTab('drive');
  setLoading(true, '正在讀取 Google Drive...');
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
        state.historyStack.push({ id: folderId, name: folderName, type: 'folder' });
      }
    }

    const items = await driveQueryAll(`'${folderId}' in parents and trashed = false`);
    const folders = [];
    const tracks = [];
    let coverFile = null;

    for (const item of items) {
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        folders.push({ id: item.id, name: item.name });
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
      try { state.currentCoverUrl = await fetchDriveBlob(coverFile.id, state.imageCache, 12); }
      catch { state.currentCoverUrl = null; }
    } else {
      state.currentCoverUrl = null;
    }

    state.folders = folders;
    state.tracks = tracks;
    renderDriveView('GOOGLE DRIVE 資料夾', folderName);
  } catch (err) {
    if (!err.message.startsWith('AUTH')) showToast(`讀取失敗：${err.message}`);
  } finally {
    setLoading(false);
  }
}

async function openQuickView(kind) {
  if (state.mode !== 'drive') {
    showToast('請先連線 Google Drive');
    switchTab('settings');
    return;
  }
  switchTab('drive');
  if (kind === 'my-drive') {
    state.historyStack = [{ id: 'root', name: '我的雲端硬碟', type: 'folder' }];
    return openDriveFolder('root', '我的雲端硬碟', false);
  }

  setLoading(true, '正在載入清單...');
  try {
    let q = '';
    let title = '';
    if (kind === 'shared') { q = 'sharedWithMe = true and trashed = false'; title = '與我共用'; }
    else if (kind === 'starred') { q = 'starred = true and trashed = false'; title = '已加星號'; }
    else if (kind === 'all-audio') { q = "mimeType contains 'audio/' and trashed = false"; title = '所有音訊檔'; }

    state.historyStack = [{ id: kind, name: title, type: 'quick' }];
    state.currentFolderId = kind;
    state.currentFolderName = title;
    const items = await driveQueryAll(q);
    state.folders = items.filter((i) => i.mimeType === 'application/vnd.google-apps.folder').map((i) => ({ id: i.id, name: i.name }));
    state.tracks = items.filter((i) => isAudio(i.name, i.mimeType)).map((i) => mapTrack(i, title));
    state.currentCoverUrl = null;
    renderDriveView('GOOGLE DRIVE', title);
  } catch (err) {
    if (!err.message.startsWith('AUTH')) showToast(`載入失敗：${err.message}`);
  } finally {
    setLoading(false);
  }
}

function handleLocalFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  let coverUrl = null;
  const tracks = [];
  for (const f of files) {
    if (f.type.startsWith('image/') && !coverUrl) coverUrl = URL.createObjectURL(f);
    else if (isAudio(f.name, f.type)) {
      tracks.push({
        id: `local:${f.name}:${f.size}`,
        source: 'local',
        blobUrl: URL.createObjectURL(f),
        name: f.name,
        title: cleanTitle(f.name),
        folderName: '手機本機檔案',
        ext: getExt(f.name) || 'audio',
        size: f.size,
        modifiedTime: new Date(f.lastModified).toISOString(),
        coverUrl: null
      });
    }
  }
  if (!tracks.length) return showToast('未找到支援的音訊檔案');
  if (coverUrl) tracks.forEach((t) => (t.coverUrl = coverUrl));

  state.mode = 'local';
  state.folders = [];
  state.tracks = tracks;
  state.currentCoverUrl = coverUrl;
  state.historyStack = [{ id: 'local', name: '手機本機檔案', type: 'local' }];
  updateConnBadge();
  switchTab('drive');
  renderDriveView('本機試用模式', '手機本機音樂');
  showToast(`已載入 ${tracks.length} 首本機歌曲`);
}

// ==========================================
// Rendering
// ==========================================
function switchTab(tab) {
  state.activeTab = tab;
  Object.entries(el.tabs).forEach(([k, node]) => node.classList.toggle('hidden', k !== tab));
  document.querySelectorAll('.bnav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));

  const titles = {
    drive: state.currentFolderName || 'DriveStream',
    library: '音樂庫',
    favorites: '收藏與紀錄',
    settings: '設定'
  };
  el.pageTitle.textContent = titles[tab];
  el.btnBack.classList.toggle('hidden', tab !== 'drive' || state.historyStack.length <= 1);

  if (tab === 'library') renderPinned();
  if (tab === 'favorites') renderFavoritesTab();
}

function updateConnBadge() {
  if (state.mode === 'drive') {
    el.connPill.textContent = '已連線 Google Drive';
    el.connPill.className = 'conn-pill connected';
    el.btnLogout.classList.remove('hidden');
  } else if (state.mode === 'local') {
    el.connPill.textContent = '本機檔案模式';
    el.connPill.className = 'conn-pill local';
    el.btnLogout.classList.add('hidden');
  } else {
    el.connPill.textContent = '尚未連線';
    el.connPill.className = 'conn-pill';
    el.btnLogout.classList.add('hidden');
  }
}

function renderDriveView(label, name) {
  el.welcomeCard.classList.add('hidden');
  el.driveJumpBar.classList.toggle('hidden', state.mode !== 'drive');
  el.folderHero.classList.remove('hidden');
  el.pageTitle.textContent = name;
  el.btnBack.classList.toggle('hidden', state.historyStack.length <= 1);

  el.heroLabel.textContent = label;
  el.heroName.textContent = name;
  el.heroCover.innerHTML = state.currentCoverUrl ? `<img src="${state.currentCoverUrl}" alt="cover" />` : ICONS.noteXl;

  const canPin = state.mode === 'drive' && !['root', 'shared', 'starred', 'all-audio'].includes(state.currentFolderId);
  el.btnPinFolder.classList.toggle('hidden', !canPin);
  if (canPin) {
    const pinned = state.pinned.some((p) => p.id === state.currentFolderId);
    el.btnPinFolder.classList.toggle('pinned', pinned);
  }

  applyFilterAndSort();
}

function applyFilterAndSort() {
  const q = state.searchQuery.trim().toLowerCase();
  const folders = q ? state.folders.filter((f) => f.name.toLowerCase().includes(q)) : state.folders;
  let tracks = q ? state.tracks.filter((t) => t.title.toLowerCase().includes(q)) : [...state.tracks];

  tracks.sort((a, b) => {
    if (state.sortBy === 'name-asc') return a.title.localeCompare(b.title, 'zh-Hant', { numeric: true });
    if (state.sortBy === 'name-desc') return b.title.localeCompare(a.title, 'zh-Hant', { numeric: true });
    return (b.modifiedTime || '').localeCompare(a.modifiedTime || '');
  });
  state.filteredTracks = tracks;
  el.heroStats.textContent = `${tracks.length} 首曲目 · ${folders.length} 個子資料夾`;

  el.foldersWrap.classList.toggle('hidden', folders.length === 0);
  el.folderList.innerHTML = '';
  folders.forEach((f) => {
    const div = document.createElement('div');
    div.className = 'folder-card';
    div.innerHTML = `<span class="folder-ico">${ICONS.folder}</span><span class="folder-card-name">${escapeHtml(f.name)}</span>`;
    div.addEventListener('click', () => openDriveFolder(f.id, f.name, true));
    el.folderList.appendChild(div);
  });

  el.tracksWrap.classList.toggle('hidden', tracks.length === 0);
  renderTrackListInto(el.trackList, tracks);
  el.emptyBox.classList.toggle('hidden', folders.length > 0 || tracks.length > 0);
}

function renderTrackListInto(container, tracks) {
  container.innerHTML = '';
  if (!tracks.length) {
    container.innerHTML = `<div class="empty-box"><div class="empty-ico">${ICONS.noteXl}</div><p>目前沒有曲目</p></div>`;
    return;
  }

  tracks.forEach((t, idx) => {
    const isCur = state.currentTrack?.id === t.id;
    const isFav = Boolean(state.favorites[t.id]);
    const lossless = ['flac', 'wav', 'alac', 'aiff'].includes(t.ext);
    const row = document.createElement('div');
    row.className = `track-item${isCur ? ' playing' : ''}`;
    const numHtml = isCur && state.isPlaying
      ? `<div class="wave-bars"><span></span><span></span><span></span></div>`
      : `${idx + 1}`;
    row.innerHTML = `
      <span class="ti-num">${numHtml}</span>
      <div class="ti-info">
        <div class="ti-title">${escapeHtml(t.title)}</div>
        <div class="ti-sub">
          <span class="fmt-badge${lossless ? ' lossless' : ''}">${escapeHtml(t.ext)}</span>
          <span>${escapeHtml(t.folderName)}</span>
        </div>
      </div>
      <button class="ti-btn btn-fav${isFav ? ' fav' : ''}" aria-label="最愛">${isFav ? ICONS.heartFilled : ICONS.heart}</button>
    `;
    row.addEventListener('click', (e) => {
      if (e.target.closest('.btn-fav')) return;
      playFromList(tracks, idx);
    });
    row.querySelector('.btn-fav').addEventListener('click', () => toggleFav(t));
    container.appendChild(row);
  });
}

function renderPinned() {
  el.pinnedList.innerHTML = '';
  if (!state.pinned.length) {
    el.pinnedList.innerHTML = `<p class="card-desc">在資料夾頁面點擊釘選按鈕，即可把常聽的資料夾固定在這裡。</p>`;
    return;
  }
  state.pinned.forEach((p) => {
    const card = document.createElement('div');
    card.className = 'pin-card';
    card.innerHTML = `<div class="pin-left"><span class="folder-ico">${ICONS.folder}</span><span>${escapeHtml(p.name)}</span></div><button class="text-btn btn-unpin">移除</button>`;
    card.addEventListener('click', (e) => {
      if (e.target.closest('.btn-unpin')) {
        state.pinned = state.pinned.filter((x) => x.id !== p.id);
        localStorage.setItem(STORAGE_KEYS.pinned, JSON.stringify(state.pinned));
        renderPinned();
        return;
      }
      state.historyStack = [{ id: 'root', name: '我的雲端硬碟', type: 'folder' }, { id: p.id, name: p.name, type: 'folder' }];
      openDriveFolder(p.id, p.name, false);
    });
    el.pinnedList.appendChild(card);
  });
}

function renderFavoritesTab() {
  const list = state.favSubTab === 'fav' ? Object.values(state.favorites) : state.recent;
  renderTrackListInto(el.favTrackList, list);
}

function renderQueue() {
  el.queueTitle.textContent = `待播清單 (${state.queue.length})`;
  el.queueList.innerHTML = '';
  state.queue.forEach((t, i) => {
    const row = document.createElement('div');
    row.className = `q-row${i === state.queueIndex ? ' current' : ''}`;
    row.innerHTML = `<span>${i === state.queueIndex ? ICONS.play : i + 1}</span><span class="q-title">${escapeHtml(t.title)}</span>`;
    row.addEventListener('click', () => {
      state.queueIndex = i;
      playTrack(t);
    });
    el.queueList.appendChild(row);
  });
}

// ==========================================
// Background-Resilient Playback Engine
// ==========================================
function playFromList(list, idx) {
  state.queue = [...list];
  state.queueIndex = idx;
  renderQueue();
  playTrack(state.queue[idx], false);
}

function getReadyAudioUrlSync(track) {
  if (!track) return null;
  if (track.source === 'local') return track.blobUrl;
  return state.audioCache.get(track.id) || null;
}

function playTrack(track, fromBackgroundEnded = false) {
  if (!track) return;
  const reqId = ++state.playRequestId;
  state.currentTrack = track;
  el.miniPlayer.classList.remove('hidden');

  el.miniTitle.textContent = track.title;
  el.npTitle.textContent = track.title;
  el.npArtist.textContent = track.folderName || 'Google Drive';
  el.npFolderLabel.textContent = track.folderName || 'Google Drive';
  el.npFmtBadge.textContent = track.ext.toUpperCase();
  el.npFmtBadge.classList.remove('hidden');
  updateFavIcons();

  // FAST PATH (Synchronous): If the track is already prefetched in RAM or local,
  // start playback IMMEDIATELY with ZERO awaits so iOS/Android background audio session never drops!
  const readyUrl = getReadyAudioUrlSync(track);
  if (readyUrl) {
    state.isBridging = false;
    el.audio.loop = false;
    if (el.chkEqMode.checked) enableEqGraph();
    el.audio.src = readyUrl;
    el.audio.playbackRate = SPEEDS[state.speedIndex];
    const playPromise = el.audio.play();
    finalizePlaybackUI(track, playPromise, reqId);
    return;
  }

  // SLOW PATH (Needs network fetch):
  // If we are transitioning in the background, synchronously play a tiny silent WAV loop
  // to keep the OS media session alive so mobile OS won't suspend our fetch()!
  setPlayIcons('loading');
  el.miniSub.textContent = '載入串流中...';

  if (fromBackgroundEnded) {
    state.isBridging = true;
    el.audio.src = SILENT_BRIDGE_URL;
    el.audio.loop = true;
    el.audio.play().catch(() => {});
  }

  fetchDriveBlob(track.id, state.audioCache, 5)
    .then((audioUrl) => {
      if (reqId !== state.playRequestId) return;
      state.isBridging = false;
      el.audio.loop = false;
      if (el.chkEqMode.checked) enableEqGraph();
      el.audio.src = audioUrl;
      el.audio.playbackRate = SPEEDS[state.speedIndex];
      const playPromise = el.audio.play();
      finalizePlaybackUI(track, playPromise, reqId);
    })
    .catch((err) => {
      if (reqId !== state.playRequestId) return;
      state.isBridging = false;
      el.audio.loop = false;
      state.isPlaying = false;
      setPlayIcons('play');
      el.miniSub.textContent = '播放失敗';
      showToast(`無法播放：${err.message}`);
    });
}

function finalizePlaybackUI(track, playPromise, reqId) {
  // Update artwork asynchronously AFTER audio.play() has already been kicked off
  const cachedArt = track.coverUrl || state.currentCoverUrl || (track.coverFileId ? state.imageCache.get(track.coverFileId) : null);
  applyArtwork(cachedArt);
  updateMediaSession(track, cachedArt);

  if (!cachedArt && track.coverFileId && state.mode === 'drive') {
    fetchDriveBlob(track.coverFileId, state.imageCache, 12)
      .then((artUrl) => {
        if (reqId !== state.playRequestId) return;
        applyArtwork(artUrl);
        updateMediaSession(track, artUrl);
      })
      .catch(() => {});
  }

  Promise.resolve(playPromise)
    .then(() => {
      if (reqId !== state.playRequestId) return;
      state.isPlaying = true;
      setPlayIcons('pause');
      el.miniSub.textContent = `${track.folderName} · ${track.ext.toUpperCase()}`;

      state.recent = [track, ...state.recent.filter((x) => x.id !== track.id)].slice(0, 40);
      localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(state.recent));

      if (state.activeTab === 'drive') renderTrackListInto(el.trackList, state.filteredTracks);
      renderQueue();
      prefetchUpcoming(2);
    })
    .catch((err) => {
      if (reqId !== state.playRequestId) return;
      state.isPlaying = false;
      setPlayIcons('play');
      el.miniSub.textContent = '請點擊播放';
      showToast(`播放受阻：${err.message}`);
    });
}

function applyArtwork(artUrl) {
  el.miniCover.innerHTML = artUrl ? `<img src="${artUrl}" alt="cover" />` : ICONS.note;
  el.npArtBox.innerHTML = artUrl ? `<img src="${artUrl}" alt="cover" />` : ICONS.noteXxl;
  el.npBackdrop.style.backgroundImage = artUrl ? `url("${artUrl}")` : '';
}

function prefetchUpcoming(count = 2) {
  if (state.mode !== 'drive' || state.queue.length < 2) return;
  let cursor = state.queueIndex;
  for (let i = 0; i < count; i++) {
    const nextIdx = (cursor + 1) < state.queue.length ? cursor + 1 : (state.repeat === 'all' ? 0 : -1);
    if (nextIdx < 0 || nextIdx === state.queueIndex) break;
    const t = state.queue[nextIdx];
    if (t && t.source === 'drive' && !state.audioCache.has(t.id)) {
      fetchDriveBlob(t.id, state.audioCache, 5).catch(() => {});
    }
    cursor = nextIdx;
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
    setPlayIcons('play');
    return;
  }
  state.queueIndex = idx;
  playTrack(state.queue[idx], auto);
}

function playPrev() {
  if (!state.queue.length) return;
  if (el.audio.currentTime > 3) { el.audio.currentTime = 0; return; }
  state.queueIndex = state.queueIndex > 0 ? state.queueIndex - 1 : state.queue.length - 1;
  playTrack(state.queue[state.queueIndex], false);
}

function togglePlay() {
  if (!state.currentTrack) return;
  if (el.audio.paused) {
    el.audio.play();
    state.isPlaying = true;
    setPlayIcons('pause');
  } else {
    el.audio.pause();
    state.isPlaying = false;
    setPlayIcons('play');
  }
  if (state.activeTab === 'drive') renderTrackListInto(el.trackList, state.filteredTracks);
}

function updateMediaSession(track, artUrl) {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.folderName || 'Google Drive',
    album: 'DriveStream',
    artwork: artUrl ? [{ src: artUrl, sizes: '512x512', type: 'image/jpeg' }] : []
  });
  navigator.mediaSession.setActionHandler('play', togglePlay);
  navigator.mediaSession.setActionHandler('pause', togglePlay);
  navigator.mediaSession.setActionHandler('previoustrack', playPrev);
  navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
  try {
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime != null && isFinite(el.audio.duration)) {
        el.audio.currentTime = details.seekTime;
      }
    });
  } catch {}
}

function syncMediaSessionPosition() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
  if (state.isBridging || !isFinite(el.audio.duration) || el.audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: el.audio.duration,
      playbackRate: el.audio.playbackRate || 1,
      position: Math.min(el.audio.currentTime, el.audio.duration)
    });
  } catch {}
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
  updateFavIcons();
  if (state.activeTab === 'drive') renderTrackListInto(el.trackList, state.filteredTracks);
  if (state.activeTab === 'favorites') renderFavoritesTab();
}

function updateFavIcons() {
  const isFav = state.currentTrack && Boolean(state.favorites[state.currentTrack.id]);
  el.btnNpFav.innerHTML = isFav ? ICONS.heartFilled : ICONS.heart;
  el.btnNpFav.style.color = isFav ? '#60a5fa' : '';
}

function updateRepeatIcon() {
  el.btnRepeat.innerHTML = state.repeat === 'one' ? ICONS.repeatOne : ICONS.repeat;
  el.btnRepeat.classList.toggle('active', state.repeat !== 'off');
}

// ==========================================
// Event Bindings & Boot
// ==========================================
function bindEvents() {
  setPlayIcons('play');
  updateFavIcons();
  updateRepeatIcon();

  document.querySelectorAll('.bnav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  el.btnBack.addEventListener('click', () => {
    if (state.historyStack.length <= 1) return;
    state.historyStack.pop();
    const prev = state.historyStack[state.historyStack.length - 1];
    if (prev.type === 'folder') openDriveFolder(prev.id, prev.name, false);
    else if (prev.type === 'quick') openQuickView(prev.id);
  });

  el.btnToggleSearch.addEventListener('click', () => {
    el.searchBar.classList.toggle('hidden');
    if (!el.searchBar.classList.contains('hidden')) el.searchInput.focus();
  });
  el.btnClearSearch.addEventListener('click', () => {
    state.searchQuery = '';
    el.searchInput.value = '';
    el.searchBar.classList.add('hidden');
    applyFilterAndSort();
  });
  el.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    applyFilterAndSort();
  });
  el.btnRefresh.addEventListener('click', () => {
    if (state.mode === 'drive') openDriveFolder(state.currentFolderId, state.currentFolderName, false);
  });

  el.btnWelcomeConnect.addEventListener('click', () => {
    if (state.clientId) startGoogleLogin();
    else switchTab('settings');
  });
  el.btnWelcomeLocal.addEventListener('click', () => el.localFilesInput.click());
  el.btnPickLocal.addEventListener('click', () => el.localFilesInput.click());
  el.localFilesInput.addEventListener('change', (e) => handleLocalFiles(e.target.files));

  el.btnJumpFolder.addEventListener('click', () => {
    const id = parseFolderId(el.folderUrlInput.value);
    if (!id) return showToast('請貼上正確的 Google Drive 資料夾連結');
    el.folderUrlInput.value = '';
    openDriveFolder(id, null, true);
  });

  el.btnPlayAll.addEventListener('click', () => {
    if (!state.filteredTracks.length) return showToast('目前沒有可播放曲目');
    state.shuffle = false;
    el.btnShuffle.classList.remove('active');
    playFromList(state.filteredTracks, 0);
  });
  el.btnShuffleAll.addEventListener('click', () => {
    if (!state.filteredTracks.length) return showToast('目前沒有可播放曲目');
    state.shuffle = true;
    el.btnShuffle.classList.add('active');
    playFromList(state.filteredTracks, Math.floor(Math.random() * state.filteredTracks.length));
  });
  el.btnPinFolder.addEventListener('click', () => {
    const exists = state.pinned.some((p) => p.id === state.currentFolderId);
    if (exists) {
      state.pinned = state.pinned.filter((p) => p.id !== state.currentFolderId);
      showToast('已取消釘選');
    } else {
      state.pinned.push({ id: state.currentFolderId, name: state.currentFolderName });
      showToast('已釘選到音樂庫');
    }
    localStorage.setItem(STORAGE_KEYS.pinned, JSON.stringify(state.pinned));
    el.btnPinFolder.classList.toggle('pinned', !exists);
  });
  el.chkRecursive.addEventListener('change', (e) => {
    state.recursive = e.target.checked;
    if (state.mode === 'drive') openDriveFolder(state.currentFolderId, state.currentFolderName, false);
  });
  el.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    applyFilterAndSort();
  });

  document.querySelectorAll('.quick-tile').forEach((tile) => {
    tile.addEventListener('click', () => openQuickView(tile.dataset.quick));
  });
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.favSubTab = btn.dataset.sub;
      renderFavoritesTab();
    });
  });

  el.redirectUriInput.value = getRedirectUri();
  el.clientIdInput.value = state.clientId;
  el.btnCopyUri.addEventListener('click', async () => {
    await navigator.clipboard.writeText(el.redirectUriInput.value);
    showToast('已複製重新導向 URI');
  });
  el.btnSaveLogin.addEventListener('click', () => {
    const cid = el.clientIdInput.value.trim();
    if (!cid) return showToast('請先貼上 Client ID');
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
    el.welcomeCard.classList.remove('hidden');
    el.folderHero.classList.add('hidden');
    el.foldersWrap.classList.add('hidden');
    el.tracksWrap.classList.add('hidden');
    showToast('已登出 Google Drive');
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

  // Force refresh PWA cache button
  el.btnForceUpdate.addEventListener('click', async () => {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    showToast('已清除快取，即將重新載入...');
    setTimeout(() => window.location.reload(), 600);
  });

  // Mini Player & Now Playing
  el.miniOpenArea.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    el.npSheet.classList.add('open');
  });
  el.btnNpClose.addEventListener('click', () => el.npSheet.classList.remove('open'));
  el.btnMiniPlay.addEventListener('click', togglePlay);
  el.btnMiniNext.addEventListener('click', () => playNext(false));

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
    updateRepeatIcon();
    showToast({ off: '關閉循環', all: '清單循環', one: '單曲循環' }[state.repeat]);
  });
  el.btnSpeed.addEventListener('click', () => {
    state.speedIndex = (state.speedIndex + 1) % SPEEDS.length;
    const r = SPEEDS[state.speedIndex];
    el.audio.playbackRate = r;
    el.btnSpeed.textContent = `${r}x`;
    syncMediaSessionPosition();
  });
  el.btnSleep.addEventListener('click', () => {
    const mins = [0, 15, 30, 60];
    state.sleepMin = mins[(mins.indexOf(state.sleepMin) + 1) % mins.length];
    clearTimeout(state.sleepTimerId);
    if (!state.sleepMin) {
      el.sleepLabel.textContent = '睡眠定時';
      showToast('已關閉睡眠定時');
    } else {
      el.sleepLabel.textContent = `${state.sleepMin} 分鐘`;
      showToast(`${state.sleepMin} 分鐘後自動暫停`);
      state.sleepTimerId = setTimeout(() => {
        el.audio.pause();
        state.isPlaying = false;
        setPlayIcons('play');
        el.sleepLabel.textContent = '睡眠定時';
      }, state.sleepMin * 60000);
    }
  });

  const openQ = () => el.queueModal.classList.remove('hidden');
  el.btnNpQueue.addEventListener('click', openQ);
  el.btnOpenQueue2.addEventListener('click', openQ);
  el.btnCloseQueue.addEventListener('click', () => el.queueModal.classList.add('hidden'));
  el.queueModal.addEventListener('click', (e) => { if (e.target === el.queueModal) el.queueModal.classList.add('hidden'); });
  el.btnClearQueue.addEventListener('click', () => {
    state.queue = state.currentTrack ? [state.currentTrack] : [];
    state.queueIndex = state.currentTrack ? 0 : -1;
    renderQueue();
  });

  // Seek bar & audio events
  let seeking = false;
  el.npSeek.addEventListener('touchstart', () => (seeking = true), { passive: true });
  el.npSeek.addEventListener('mousedown', () => (seeking = true));
  el.npSeek.addEventListener('input', () => {
    if (el.audio.duration) el.npTimeCur.textContent = formatTime((el.npSeek.value / 1000) * el.audio.duration);
  });
  el.npSeek.addEventListener('change', () => {
    if (el.audio.duration) el.audio.currentTime = (el.npSeek.value / 1000) * el.audio.duration;
    seeking = false;
    syncMediaSessionPosition();
  });

  el.audio.addEventListener('loadedmetadata', () => {
    if (!state.isBridging) syncMediaSessionPosition();
  });

  el.audio.addEventListener('timeupdate', () => {
    if (state.isBridging || seeking || !el.audio.duration) return;
    const pct = (el.audio.currentTime / el.audio.duration) * 100;
    el.miniProgressFill.style.width = `${pct}%`;
    el.npSeek.value = Math.floor(pct * 10);
    el.npTimeCur.textContent = formatTime(el.audio.currentTime);
    el.npTimeTot.textContent = formatTime(el.audio.duration);

    // Ensure next 2 tracks are definitely prefetched when <= 45s remaining
    if (el.audio.duration - el.audio.currentTime < 45) {
      prefetchUpcoming(2);
    }
  });

  // Synchronous background track transition
  el.audio.addEventListener('ended', () => {
    if (state.isBridging) return;
    playNext(true);
  });

  // Swipe gestures on Now Playing cover
  let touchStartX = 0;
  let touchStartY = 0;
  el.npArtBox.addEventListener('touchstart', (e) => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });
  el.npArtBox.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) playNext(false);
      else playPrev();
    } else if (dy > 80 && Math.abs(dy) > Math.abs(dx)) {
      el.npSheet.classList.remove('open');
    }
  }, { passive: true });
}

function boot() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {});
  }
  bindEvents();
  const justLoggedIn = checkOAuthCallback();

  if (state.accessToken && state.tokenExpiry && Date.now() < state.tokenExpiry) {
    state.mode = 'drive';
    updateConnBadge();
    if (justLoggedIn) showToast('已成功連線 Google Drive');
    openDriveFolder('root', '我的雲端硬碟', false);
  } else {
    updateConnBadge();
  }
}

boot();
