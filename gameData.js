/**
 * gameData.js — Lógica de tempo de jogo, conquistas locais, favoritos e status.
 * Usado pelo renderer (index.html, fullscreen.html).
 */

// ===== HELPERS =====
function api() { return window.sagileExtensions || window.api || null; }

function gameIdFromItem(item) {
  if (!item) return null;
  if (item.gameId || item.id) return item.gameId || item.id;
  if (typeof item.path !== 'string') return null;
  let encoded;
  try {
    encoded = btoa(item.path);
  } catch (_) {
    encoded = btoa(Array.from(new TextEncoder().encode(item.path), byte => String.fromCharCode(byte)).join(''));
  }
  return encoded.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32);
}

function formatPlaytime(seconds) {
  if (!seconds || seconds < 60) return seconds ? `${seconds}s` : '0h';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// ===== CACHE LOCAL =====
let _gameDataCache = null;

async function loadGameData(force = false) {
  if (_gameDataCache && !force) return _gameDataCache;
  const a = api();
  if (!a) return {};
  try {
    const r = await a.getGameData();
    _gameDataCache = (r.ok && r.data) ? r.data : {};
  } catch (_) { _gameDataCache = {}; }
  return _gameDataCache;
}

async function saveGameDataEntry(gameId, patch) {
  if (!gameId) return;
  const a = api();
  if (!a) return;
  if (_gameDataCache) {
    _gameDataCache[gameId] = Object.assign(_gameDataCache[gameId] || { playtime: 0, achievements: [], status: 'nao-iniciado', favorite: false }, patch);
  }
  await a.setGameData({ gameId, patch });
}

async function resetAllGameData() {
  const a = api();
  if (!a) return;
  _gameDataCache = {};
  await a.resetGameData();
}

// ===== TEMPO DE JOGO =====
async function getPlaytime(gameId) {
  const data = await loadGameData();
  return (data[gameId] && data[gameId].playtime) || 0;
}

// ===== STATUS =====
const STATUS_LABELS = {
  'nao-iniciado': 'Não iniciado',
  'jogando': 'Jogando',
  'completo': 'Completo',
};

async function getStatus(gameId) {
  const data = await loadGameData();
  return (data[gameId] && data[gameId].status) || 'nao-iniciado';
}

async function setStatus(gameId, status) {
  await saveGameDataEntry(gameId, { status });
}

// ===== FAVORITOS =====
async function isFavorite(gameId) {
  const data = await loadGameData();
  return !!(data[gameId] && data[gameId].favorite);
}

async function toggleFavorite(gameId) {
  const data = await loadGameData();
  const current = !!(data[gameId] && data[gameId].favorite);
  await saveGameDataEntry(gameId, { favorite: !current });
  return !current;
}

// ===== CONQUISTAS LOCAIS =====
/** Conquistas padrão por jogo (baseadas no nome/extensão) */
const DEFAULT_ACHIEVEMENTS = [
  { id: 'first_launch', title: 'Primeira Vez', desc: 'Iniciou o jogo pela primeira vez', icon: '🎮' },
  { id: 'play_1h',      title: '1 Hora de Jogo', desc: 'Jogou por 1 hora', icon: '⏱️' },
  { id: 'play_5h',      title: '5 Horas de Jogo', desc: 'Jogou por 5 horas', icon: '🕐' },
  { id: 'play_10h',     title: 'Veterano', desc: 'Jogou por 10 horas', icon: '🏅' },
  { id: 'completed',    title: 'Zerado!', desc: 'Marcou o jogo como completo', icon: '🏆' },
];

async function getAchievements(gameId) {
  const data = await loadGameData();
  const unlocked = (data[gameId] && data[gameId].achievements) || [];
  return DEFAULT_ACHIEVEMENTS.map(a => ({
    ...a,
    unlocked: unlocked.includes(a.id),
    unlockedAt: (data[gameId] && data[gameId].achievementDates && data[gameId].achievementDates[a.id]) || null,
  }));
}

async function unlockAchievement(gameId, achievementId) {
  const data = await loadGameData();
  const entry = data[gameId] || { playtime: 0, achievements: [], status: 'nao-iniciado', favorite: false };
  if (entry.achievements && entry.achievements.includes(achievementId)) return false;
  const achievements = [...(entry.achievements || []), achievementId];
  const achievementDates = { ...(entry.achievementDates || {}), [achievementId]: Date.now() };
  await saveGameDataEntry(gameId, { achievements, achievementDates });
  return true;
}

async function checkAutoAchievements(gameId, playtime) {
  const unlocked = [];
  if (playtime >= 1) {
    const ok = await unlockAchievement(gameId, 'first_launch');
    if (ok) unlocked.push('first_launch');
  }
  if (playtime >= 3600) {
    const ok = await unlockAchievement(gameId, 'play_1h');
    if (ok) unlocked.push('play_1h');
  }
  if (playtime >= 18000) {
    const ok = await unlockAchievement(gameId, 'play_5h');
    if (ok) unlocked.push('play_5h');
  }
  if (playtime >= 36000) {
    const ok = await unlockAchievement(gameId, 'play_10h');
    if (ok) unlocked.push('play_10h');
  }
  return unlocked;
}

// ===== ESTATÍSTICAS GERAIS =====
async function getProgressStats(libraryItems) {
  const data = await loadGameData();
  const stats = {
    mostPlayed: null,
    mostPlayedTime: 0,
    totalAchievements: 0,
    sortedByPlaytime: [],
  };

  const enriched = libraryItems.map(item => {
    const gid = gameIdFromItem(item);
    const entry = data[gid] || {};
    return {
      ...item,
      gameId: gid,
      playtime: entry.playtime || 0,
      status: entry.status || 'nao-iniciado',
      favorite: !!entry.favorite,
      achievementsUnlocked: (entry.achievements || []).length,
    };
  });

  enriched.forEach(item => {
    stats.totalAchievements += item.achievementsUnlocked;
    if (item.playtime > stats.mostPlayedTime) {
      stats.mostPlayedTime = item.playtime;
      stats.mostPlayed = item;
    }
  });

  stats.sortedByPlaytime = [...enriched].sort((a, b) => b.playtime - a.playtime);
  return stats;
}

// ===== INTRO DE VÍDEO =====
const INTRO_VIDEO_KEY = 'sagile_intro_video_';

function getIntroVideo(gameId) {
  try { return localStorage.getItem(INTRO_VIDEO_KEY + gameId) || null; } catch (_) { return null; }
}

function setIntroVideo(gameId, videoPath) {
  try { localStorage.setItem(INTRO_VIDEO_KEY + gameId, videoPath); } catch (_) {}
}

async function playIntroAndLaunch(item, compatibles, launchFn) {
  const gameId = gameIdFromItem(item);
  const videoPath = getIntroVideo(gameId);

  if (!videoPath) {
    await launchFn();
    return;
  }

  // Converte para file URL
  const a = api();
  let videoUrl = null;
  if (a) {
    try {
      const fr = await a.toFileUrl(videoPath);
      if (fr.ok) videoUrl = fr.url;
    } catch (_) {}
  }

  if (!videoUrl) { await launchFn(); return; }

  // Cria overlay de vídeo
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:#000;z-index:99999;display:flex;align-items:center;justify-content:center;flex-direction:column;';
  const video = document.createElement('video');
  video.src = videoUrl;
  video.autoplay = true;
  video.style.cssText = 'max-width:100%;max-height:90vh;object-fit:contain;';
  const skipBtn = document.createElement('button');
  skipBtn.textContent = 'Pular ▶';
  skipBtn.style.cssText = 'margin-top:16px;padding:8px 20px;background:rgba(0,212,255,0.2);border:1px solid rgba(0,212,255,0.5);color:#fff;border-radius:8px;cursor:pointer;font-size:14px;';
  overlay.appendChild(video);
  overlay.appendChild(skipBtn);
  document.body.appendChild(overlay);

  let finished = false;
  const finish = async () => {
    if (finished) return;
    finished = true;
    video.pause();
    overlay.remove();
    await launchFn();
  };

  video.onended = finish;
  video.onerror = finish;
  skipBtn.onclick = finish;
}

window.GameData = {
  gameIdFromItem,
  formatPlaytime,
  loadGameData,
  saveGameDataEntry,
  resetAllGameData,
  getPlaytime,
  getStatus,
  setStatus,
  STATUS_LABELS,
  isFavorite,
  toggleFavorite,
  getAchievements,
  unlockAchievement,
  checkAutoAchievements,
  getProgressStats,
  getIntroVideo,
  setIntroVideo,
  playIntroAndLaunch,
};
