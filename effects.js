(() => {
  const STORAGE_KEY = 'eclipse7_effects_settings';
  const DEFAULT_SETTINGS = { frame: 'none', intro: false, oldTv: false };
  const FRAME_ASSETS = {
    tv1: 'effects/tvmold.png',
    tv2: 'effects/tvmold%202.png'
  };
  const INTRO_ASSET = 'effects/introg.mp4';

  let settings = { ...DEFAULT_SETTINGS };
  let effectsRoot = null;
  let activeIntro = null;
  let effectsFallbackTimer = null;
  let initialized = false;
  let ipcInitialized = false;

  const api = () => window.sagileExtensions;
  const normalize = value => ({
    frame: ['none', 'tv1', 'tv2'].includes(value?.frame) ? value.frame : 'none',
    intro: value?.intro === undefined ? false : Boolean(value.intro),
    oldTv: value?.oldTv === undefined ? false : Boolean(value.oldTv)
  });

  function readLocalSettings() {
    try {
      return normalize({ ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') });
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function writeLocalSettings() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch (_) {}
  }

  function toast(message, type = 'error') {
    if (typeof window.showToast === 'function') window.showToast(message, type);
  }

  function renderSettings() {
    document.querySelectorAll('#effectsFrameOptions [data-frame]').forEach(button => {
      const active = button.dataset.frame === settings.frame;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const intro = document.getElementById('effectsIntroEnabled');
    const oldTv = document.getElementById('effectsOldTvEnabled');
    if (intro) intro.checked = settings.intro;
    if (oldTv) oldTv.checked = settings.oldTv;
  }

  async function refreshSettings() {
    if (!api()?.getEffectsSettings) {
      settings = readLocalSettings();
      renderSettings();
      return settings;
    }
    try {
      const result = await api().getEffectsSettings();
      if (result?.ok) settings = normalize(result.settings);
      else settings = readLocalSettings();
    } catch (_) {
      settings = readLocalSettings();
    }
    writeLocalSettings();
    renderSettings();
    return settings;
  }

  async function updateSettings(patch) {
    const previous = settings;
    settings = normalize({ ...settings, ...patch });
    writeLocalSettings();
    renderSettings();
    if (!api()?.setEffectsSettings) return settings;
    try {
      const result = await api().setEffectsSettings(settings);
      if (result?.ok) settings = normalize(result.settings);
      else {
        settings = previous;
        toast(result?.error || 'Não foi possível salvar os efeitos.');
      }
    } catch (error) {
      settings = previous;
      toast(error.message || 'Não foi possível salvar os efeitos.');
    }
    writeLocalSettings();
    renderSettings();
    return settings;
  }

  async function openEffectsModal() {
    await refreshSettings();
    if (typeof window.openModal === 'function') window.openModal('effectsModal');
    else {
      const modal = document.getElementById('effectsModal');
      if (modal) modal.style.display = 'flex';
    }
  }

  function closeEffectsModal() {
    if (typeof window.closeModal === 'function') window.closeModal('effectsModal');
    else {
      const modal = document.getElementById('effectsModal');
      if (modal) modal.style.display = 'none';
    }
  }

  function setFrameStyle(frame) {
    return updateSettings({ frame });
  }

  function setIntroEnabled(enabled) {
    return updateSettings({ intro: enabled === true });
  }

  function setOldTvEnabled(enabled) {
    return updateSettings({ oldTv: enabled === true });
  }

  function notifyIntroFinished(requestId) {
    if (!requestId || !api()?.finishGameIntro) return;
    try {
      const result = api().finishGameIntro(requestId);
      if (result?.catch) result.catch(() => {});
    } catch (_) {}
  }

  function cancelGameIntro(payload = {}) {
    if (!activeIntro) return;
    if (payload.requestId != null && activeIntro.requestId !== payload.requestId) return;
    notifyIntroFinished(removeIntro());
  }

  function removeIntro(expectedIntro = null) {
    const current = activeIntro;
    if (!current || (expectedIntro && current !== expectedIntro)) return null;
    activeIntro = null;
    current.finished = true;
    if (current.keyHandler) {
      document.removeEventListener('keydown', current.keyHandler);
    }
    current.video.pause();
    current.root.remove();
    return current.requestId;
  }

  function stopGameEffects() {
    if (effectsFallbackTimer) {
      clearTimeout(effectsFallbackTimer);
      effectsFallbackTimer = null;
    }
    // A intro de uma launch pendente só é liberada pelo próprio vídeo, pulo,
    // Escape ou timeout. Eventos de stop de outros jogos não liberam esse gate.
    if (!activeIntro?.requestId) notifyIntroFinished(removeIntro());
    effectsRoot?.remove();
    effectsRoot = null;
  }

  function startIntro(source, requestId = null) {
    const previousIntro = activeIntro;
    if (previousIntro) {
      previousIntro.finished = true;
      notifyIntroFinished(removeIntro(previousIntro));
    }
    const overlay = document.createElement('div');
    overlay.className = 'eclipse-game-intro';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Introdução do jogo');

    const video = document.createElement('video');
    video.src = source;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('playsinline', '');

    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'eclipse-game-intro-skip';
    skip.textContent = 'Pular intro';

    overlay.append(video, skip);
    document.body.appendChild(overlay);

    const intro = {
      root: overlay,
      video,
      keyHandler: null,
      requestId,
      finished: false
    };
    activeIntro = intro;

    const finish = () => {
      if (intro.finished) return;
      intro.finished = true;
      const finishedRequestId = removeIntro(intro);
      notifyIntroFinished(finishedRequestId || requestId);
    };
    video.addEventListener('ended', finish, { once: true });
    video.addEventListener('error', finish, { once: true });
    skip.addEventListener('click', finish);
    intro.keyHandler = event => {
      if (event.key === 'Escape') finish();
    };
    document.addEventListener('keydown', intro.keyHandler);

    video.play().catch(() => {
      if (intro.finished) return;
      // Autoplay com som pode ser bloqueado; tenta sem som antes de desistir.
      video.muted = true;
      video.play().catch(finish);
    });
  }

  function requestGameIntro(payload = {}) {
    const source = payload.assets?.intro || payload.intro || INTRO_ASSET;
    startIntro(source, payload.requestId);
  }

  function startGameEffects(payload = {}) {
    cancelGameIntro();
    stopGameEffects();
    settings = normalize(payload.settings || settings);
    // O oldTv é renderizado somente pelo overlay.js na janela do jogo.
    // Este renderer pertence ao launcher e não deve exibí-lo.
    if (settings.frame === 'none' && !settings.intro) return;
    const assets = payload.assets || {};
    const root = document.createElement('div');
    root.className = 'eclipse-game-effects';
    root.setAttribute('aria-hidden', 'true');

    if (settings.frame !== 'none') {
      const frame = document.createElement('img');
      frame.className = `eclipse-game-frame eclipse-frame-${settings.frame}`;
      frame.src = assets[settings.frame] || FRAME_ASSETS[settings.frame];
      frame.alt = '';
      frame.addEventListener('error', () => frame.remove(), { once: true });
      root.appendChild(frame);
    }

    if (root.childNodes.length) {
      document.body.appendChild(root);
      effectsRoot = root;
    }

    if (settings.intro) startIntro(assets.intro || INTRO_ASSET);
    if (payload.persistent === false) {
      // Sem monitoring de processo, evita deixar a camada presa indefinidamente.
      effectsFallbackTimer = setTimeout(stopGameEffects, 60000);
    }
  }

  function registerIpcListeners() {
    if (ipcInitialized) return;
    const extensions = api();
    if (!extensions) return;
    ipcInitialized = true;
    extensions.onGameEffectsStart?.(startGameEffects);
    extensions.onGameEffectsStop?.(stopGameEffects);
    extensions.onGameIntroRequest?.(requestGameIntro);
    extensions.onGameIntroCancel?.(cancelGameIntro);
    extensions.onGameSessionEnded?.(stopGameEffects);
  }

  function init() {
    if (initialized) return;
    initialized = true;
    refreshSettings();
    registerIpcListeners();
  }

  window.EclipseEffects = {
    startGameEffects,
    stopGameEffects,
    requestGameIntro,
    openEffectsModal,
    closeEffectsModal,
    refreshSettings,
    normalizeSettings: normalize
  };
  window.openEffectsModal = openEffectsModal;
  window.closeEffectsModal = closeEffectsModal;
  window.setFrameStyle = setFrameStyle;
  window.setIntroEnabled = setIntroEnabled;
  window.setOldTvEnabled = setOldTvEnabled;
  registerIpcListeners();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
