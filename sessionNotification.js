/**
 * sessionNotification.js
 * Notificações de canto (superior direito) para:
 *   - Jogo lançado  → showGameLaunchNotif(item)
 *   - Sessão encerrada → ouve game:session-ended automaticamente
 */

(function () {
  if (!window.sagileExtensions) return;

  // ── Estilos ──────────────────────────────────────────────────────────────
  const STYLE = `
    #sn-container {
      position: fixed;
      top: 80px;
      right: 18px;
      z-index: 99990;
      display: flex;
      flex-direction: column;
      gap: 10px;
      pointer-events: none;
      width: 320px;
    }
    .sn-card {
      pointer-events: all;
      background: linear-gradient(135deg, rgba(10,14,39,0.97), rgba(26,31,58,0.96));
      border: 1px solid rgba(0,212,255,0.35);
      border-radius: 12px;
      padding: 14px 14px 12px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px rgba(0,212,255,0.06);
      backdrop-filter: blur(14px);
      display: flex;
      gap: 12px;
      align-items: flex-start;
      animation: snSlideIn 0.3s cubic-bezier(0.34,1.56,0.64,1);
      position: relative;
      overflow: hidden;
    }
    .sn-card::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 2px;
    }
    .sn-card.sn-launch::before  { background: linear-gradient(90deg, #00d4ff, #8b00ff); }
    .sn-card.sn-end::before     { background: linear-gradient(90deg, #00ff88, #00d4ff); }
    @keyframes snSlideIn {
      from { opacity: 0; transform: translateX(120%); }
      to   { opacity: 1; transform: translateX(0); }
    }
    @keyframes snSlideOut {
      from { opacity: 1; transform: translateX(0); max-height: 200px; margin-bottom: 0; }
      to   { opacity: 0; transform: translateX(120%); max-height: 0;   margin-bottom: -10px; }
    }
    .sn-card.sn-hiding {
      animation: snSlideOut 0.3s ease forwards;
    }
    .sn-cover {
      width: 44px; height: 62px;
      border-radius: 6px; object-fit: cover; flex-shrink: 0;
      border: 1px solid rgba(0,212,255,0.3); background: #111;
    }
    .sn-cover-fb {
      width: 44px; height: 62px;
      border-radius: 6px; flex-shrink: 0;
      background: linear-gradient(160deg,#1a2040,#0a0e27);
      border: 1px solid rgba(0,212,255,0.2);
      display: flex; align-items: center; justify-content: center;
      font-size: 1.4rem;
    }
    .sn-body { flex: 1; min-width: 0; }
    .sn-label {
      font-size: 10px; font-weight: 700; letter-spacing: 1.2px;
      text-transform: uppercase; margin-bottom: 3px;
    }
    .sn-launch .sn-label { color: #00d4ff; }
    .sn-end    .sn-label { color: #00ff88; }
    .sn-title {
      font-size: 13px; font-weight: 700; color: #fff;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      margin-bottom: 5px;
    }
    .sn-stats { display: flex; flex-wrap: wrap; gap: 5px; }
    .sn-stat {
      background: rgba(255,255,255,0.06);
      border-radius: 5px; padding: 3px 7px;
      font-size: 11px; color: rgba(255,255,255,0.65);
    }
    .sn-stat strong { color: #fff; }
    .sn-ach {
      background: rgba(255,215,0,0.12);
      border: 1px solid rgba(255,215,0,0.3);
      border-radius: 5px; padding: 3px 7px;
      font-size: 11px; color: #ffd700;
    }
    .sn-close {
      position: absolute; top: 8px; right: 8px;
      background: none; border: none; color: rgba(255,255,255,0.3);
      font-size: 14px; cursor: pointer; line-height: 1; padding: 2px 4px;
    }
    .sn-close:hover { color: rgba(255,255,255,0.7); }
    .sn-progress {
      position: absolute; bottom: 0; left: 0;
      height: 2px; background: rgba(0,212,255,0.4);
      animation: snProgress linear forwards;
    }
    @keyframes snProgress {
      from { width: 100%; }
      to   { width: 0%; }
    }
  `;

  function ensureStyles() {
    if (document.getElementById('sn-global-styles')) return;
    const s = document.createElement('style');
    s.id = 'sn-global-styles';
    s.textContent = STYLE;
    document.head.appendChild(s);
  }

  function getContainer() {
    let c = document.getElementById('sn-container');
    if (!c) {
      c = document.createElement('div');
      c.id = 'sn-container';
      document.body.appendChild(c);
    }
    return c;
  }

  function dismissCard(card) {
    card.classList.add('sn-hiding');
    card.addEventListener('animationend', () => card.remove(), { once: true });
  }

  function createCard(type, coverUrl, title, statsHtml, ttl = 6000) {
    ensureStyles();
    const card = document.createElement('div');
    card.className = `sn-card sn-${type}`;

    const coverEl = coverUrl
      ? `<img class="sn-cover" src="${coverUrl}" alt="">`
      : `<div class="sn-cover-fb">🎮</div>`;

    const labels = { launch: '▶ Jogo iniciado', end: '✓ Sessão encerrada' };

    card.innerHTML = `
      ${coverEl}
      <div class="sn-body">
        <div class="sn-label">${labels[type] || ''}</div>
        <div class="sn-title" title="${title}">${title}</div>
        <div class="sn-stats">${statsHtml}</div>
      </div>
      <button class="sn-close" title="Fechar">✕</button>
      <div class="sn-progress" style="animation-duration:${ttl}ms;"></div>
    `;

    card.querySelector('.sn-close').onclick = () => dismissCard(card);
    getContainer().appendChild(card);

    const timer = setTimeout(() => dismissCard(card), ttl);
    card.querySelector('.sn-close').addEventListener('click', () => clearTimeout(timer), { once: true });

    return card;
  }

  // ── Notificação de LANÇAMENTO ─────────────────────────────────────────────
  async function showGameLaunchNotif(item) {
    if (!item) return;
    const title = item.displayName || item.title || item.path.split(/[\\/]/).pop();

    let coverUrl = null;
    if (item.localCoverPath) {
      const fr = await window.sagileExtensions.toFileUrl(item.localCoverPath).catch(() => ({ ok: false }));
      if (fr.ok) coverUrl = fr.url;
    }

    // Tempo total já jogado antes desta sessão
    let playtimeHtml = '';
    if (window.GameData) {
      const gid = window.GameData.gameIdFromItem(item);
      const gd  = await window.GameData.loadGameData();
      const pt  = (gd[gid] && gd[gid].playtime) || 0;
      const st  = (gd[gid] && gd[gid].status) || 'nao-iniciado';
      const STATUS = { 'nao-iniciado':'Não iniciado','jogando':'Jogando','completo':'Zerado','100pct':'100%','dropado':'Dropado' };
      playtimeHtml = `
        <span class="sn-stat"><strong>${window.GameData.formatPlaytime(pt)}</strong> jogados</span>
        <span class="sn-stat">${STATUS[st] || st}</span>
      `;
    }

    createCard('launch', coverUrl, title, playtimeHtml, 5000);
  }

  // ── Notificação de ENCERRAMENTO ───────────────────────────────────────────
  async function showSessionEndNotif({ gameId, elapsed }) {
    const api = window.sagileExtensions;
    const GD  = window.GameData;

    const [libR, gdR] = await Promise.all([
      api.getLibrary().catch(() => ({ ok: false })),
      api.getGameData().catch(() => ({ ok: false, data: {} })),
    ]);

    const items    = (libR.ok && libR.data?.items) ? libR.data.items : [];
    const gameData = (gdR.ok && gdR.data) ? gdR.data : {};
    const entry    = gameData[gameId] || {};

    const item = items.find(it => {
      const gid = GD ? GD.gameIdFromItem(it) : btoa(it.path).replace(/[^a-zA-Z0-9]/g,'').slice(0,32);
      return gid === gameId;
    });

    const title        = item ? (item.displayName || item.title || item.path.split(/[\\/]/).pop()) : 'Jogo';
    const totalPlaytime = entry.playtime || 0;
    const status        = entry.status || 'nao-iniciado';
    const STATUS        = { 'nao-iniciado':'Não iniciado','jogando':'Jogando','completo':'Zerado','100pct':'100%','dropado':'Dropado' };

    // Conquistas automáticas desta sessão
    let newAchs = [];
    if (GD && elapsed >= 1) {
      newAchs = await GD.checkAutoAchievements(gameId, totalPlaytime);
    }

    let coverUrl = null;
    if (item?.localCoverPath) {
      const fr = await api.toFileUrl(item.localCoverPath).catch(() => ({ ok: false }));
      if (fr.ok) coverUrl = fr.url;
    }

    const fmt = s => {
      if (!s || s < 60) return s ? `${s}s` : '0s';
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
      return h > 0 ? `${h}h ${m}m` : `${m}m`;
    };

    let statsHtml = `
      <span class="sn-stat">Sessão <strong>${fmt(elapsed)}</strong></span>
      <span class="sn-stat">Total <strong>${fmt(totalPlaytime)}</strong></span>
      <span class="sn-stat">${STATUS[status] || status}</span>
    `;
    newAchs.forEach(id => {
      const ACH_NAMES = { first_launch:'Primeira Vez', play_1h:'1h de Jogo', play_5h:'5h de Jogo', play_10h:'Veterano' };
      statsHtml += `<span class="sn-ach">🏆 ${ACH_NAMES[id] || id}</span>`;
    });

    createCard('end', coverUrl, title, statsHtml, 8000);

    // Atualiza seção de progresso se estiver visível
    if (typeof renderProgressSection === 'function') {
      // Força reload do cache antes de renderizar
      if (GD) await GD.loadGameData(true);
      renderProgressSection();
    }
  }

  // ── Expõe para uso externo (launchLibraryItem chama isso) ─────────────────
  window.showGameLaunchNotif = showGameLaunchNotif;

  // ── Listener automático de encerramento ───────────────────────────────────
  window.sagileExtensions.onGameSessionEnded(showSessionEndNotif);
})();
