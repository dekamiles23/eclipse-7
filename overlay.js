(() => {
  const FRAME_ASSETS = {
    tv1: 'effects/tvmold.png',
    tv2: 'effects/tvmold%202.png'
  };

  let root = null;

  function normalize(value) {
    return {
      frame: ['none', 'tv1', 'tv2'].includes(value?.frame) ? value.frame : 'none',
      oldTv: value?.oldTv === true
    };
  }

  function clear() {
    root?.remove();
    root = null;
  }

  function render(payload = {}) {
    clear();
    const settings = normalize(payload.settings);
    console.info('[EclipseGameOverlay] render', JSON.stringify(settings));
    if (settings.frame === 'none' && !settings.oldTv) return;

    const assets = payload.assets || {};
    const layer = document.createElement('div');
    layer.className = 'eclipse-game-effects';
    layer.setAttribute('aria-hidden', 'true');

    if (settings.frame !== 'none') {
      const frame = document.createElement('img');
      frame.className = `eclipse-game-frame eclipse-frame-${settings.frame}`;
      frame.src = assets[settings.frame] || FRAME_ASSETS[settings.frame];
      frame.alt = '';
      frame.addEventListener('error', () => {
        console.warn('[EclipseGameOverlay] frame-load-error', frame.src);
        frame.remove();
      }, { once: true });
      layer.appendChild(frame);
    }

    if (settings.oldTv) {
      const oldTv = document.createElement('div');
      oldTv.className = 'eclipse-old-tv';
      layer.appendChild(oldTv);
    }

    if (layer.children.length) {
      document.body.appendChild(layer);
      root = layer;
    }
  }

  window.EclipseGameOverlay = { render, clear };
  window.gameOverlay?.onUpdate?.(render);
})();
