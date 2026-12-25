/**
 * Interface de usuário para estatísticas de jogos
 * Gerencia filtros (Recente, Mais Jogados, Multiplayer) e exibição de dados
 */

(function() {
  'use strict';

  let currentFilter = 'all'; // all, recent, most-played, multiplayer
  let allGames = [];

  /**
   * Inicializa o sistema de estatísticas
   */
  async function initGameStats() {
    if (!window.sagileExtensions) {
      console.warn('[gameStats] API não disponível');
      return;
    }

    // Carrega dados iniciais
    await loadAllGames();
    
    // Configura botões de filtro
    setupFilterButtons();
    
    // Atualiza seção de progresso
    await updateProgressSection();
  }

  /**
   * Carrega todos os jogos da biblioteca
   */
  async function loadAllGames() {
    try {
      const libResult = await window.sagileExtensions.getLibrary();
      if (!libResult.ok) return;

      const statsResult = await window.sagileExtensions.getAllGameStats();
      const statsData = statsResult.ok ? statsResult.data : {};

      // Mescla dados da biblioteca com estatísticas
      allGames = (libResult.data?.items || [])
        .filter(item => !item.hidden)
        .map(item => {
          const gameId = generateGameId(item.path);
          const stats = statsData[gameId] || {};
          
          return {
            gameId,
            nome: item.displayName || item.title || item.path.split(/[\\/]/).pop(),
            caminhoExe: item.path,
            tags: stats.tags || [],
            dataAdicionado: stats.dataAdicionado || Date.now(),
            tempoJogado: stats.tempoJogado || 0,
            localCoverPath: item.localCoverPath,
            type: item.type,
            extension: item.extension
          };
        });
    } catch (err) {
      console.error('[gameStats] Erro ao carregar jogos:', err);
    }
  }

  /**
   * Gera ID único para o jogo
   */
  function generateGameId(path) {
    const bytes = new TextEncoder().encode(path.toLowerCase());
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')).replace(/[^a-zA-Z0-9]/g, '');
  }

  /**
   * Configura botões de filtro
   */
  function setupFilterButtons() {
    // Adiciona botões de filtro na interface
    const filterContainer = document.createElement('div');
    filterContainer.className = 'game-filter-buttons';
    filterContainer.style.cssText = 'display:flex;gap:10px;margin:20px 0;flex-wrap:wrap;';
    
    const filters = [
      { id: 'all', label: 'Todos', icon: '📚', i18nKey: 'library.filters.all' },
      { id: 'recent', label: 'Recente', icon: '🆕', i18nKey: 'library.filters.recent' },
      { id: 'most-played', label: 'Mais Jogados', icon: '🔥', i18nKey: 'library.filters.mostPlayed' },
      { id: 'multiplayer', label: 'Multiplayer', icon: '🎮', i18nKey: 'library.filters.multiplayer' }
    ];

    filters.forEach(filter => {
      const btn = document.createElement('button');
      btn.className = 'filter-btn';
      btn.dataset.filter = filter.id;
      btn.dataset.i18n = filter.i18nKey;
      btn.innerHTML = `${filter.icon} <span data-i18n="${filter.i18nKey}">${filter.label}</span>`;
      btn.style.cssText = 'padding:10px 20px;background:rgba(0,212,255,0.1);border:1px solid rgba(0,212,255,0.3);border-radius:8px;color:var(--text-primary);cursor:pointer;transition:all 0.2s;font-size:14px;font-weight:600;';
      
      btn.onclick = () => applyFilter(filter.id);
      
      if (filter.id === 'all') {
        btn.style.background = 'rgba(0,212,255,0.2)';
        btn.style.borderColor = 'rgba(0,212,255,0.6)';
      }
      
      filterContainer.appendChild(btn);
    });

    // Insere antes da grid de jogos
    const grid = document.getElementById('homeAppLibraryGrid');
    if (grid && grid.parentNode) {
      grid.parentNode.insertBefore(filterContainer, grid);
    }
  }

  /**
   * Aplica filtro selecionado
   */
  async function applyFilter(filterId) {
    currentFilter = filterId;
    
    // Atualiza visual dos botões
    document.querySelectorAll('.filter-btn').forEach(btn => {
      if (btn.dataset.filter === filterId) {
        btn.style.background = 'rgba(0,212,255,0.2)';
        btn.style.borderColor = 'rgba(0,212,255,0.6)';
      } else {
        btn.style.background = 'rgba(0,212,255,0.1)';
        btn.style.borderColor = 'rgba(0,212,255,0.3)';
      }
    });

    let filteredGames = [];

    try {
      switch (filterId) {
        case 'recent':
          const recentResult = await window.sagileExtensions.getRecentGames();
          filteredGames = recentResult.ok ? recentResult.games : [];
          break;
        
        case 'most-played':
          const mostPlayedResult = await window.sagileExtensions.getMostPlayedGames();
          filteredGames = mostPlayedResult.ok ? mostPlayedResult.games : [];
          break;
        
        case 'multiplayer':
          const multiplayerResult = await window.sagileExtensions.getMultiplayerGames();
          filteredGames = multiplayerResult.ok ? multiplayerResult.games : [];
          break;
        
        default:
          filteredGames = allGames;
      }

      renderGames(filteredGames);
    } catch (err) {
      console.error('[gameStats] Erro ao aplicar filtro:', err);
    }
  }

  /**
   * Renderiza lista de jogos
   */
  function renderGames(games) {
    const grid = document.getElementById('homeAppLibraryGrid');
    if (!grid) return;

    grid.innerHTML = '';

    if (!games.length) {
      grid.innerHTML = '<p style="color:var(--text-secondary);text-align:center;padding:40px;">Nenhum jogo encontrado</p>';
      return;
    }

    games.forEach(game => {
      const tile = document.createElement('button');
      tile.className = 'home-app-library-tile';
      tile.title = game.nome;
      
      const playtimeText = game.tempoJogado > 0 
        ? formatPlaytime(game.tempoJogado)
        : '';

      tile.innerHTML = `
        <div class="home-app-library-cover-wrap">
          <div class="home-app-library-cover-fallback" style="display:flex">${game.nome[0].toUpperCase()}</div>
          ${playtimeText ? `<div class="playtime-badge">${playtimeText}</div>` : ''}
        </div>
        <span class="home-app-library-title-overlay">${game.nome}</span>
        ${game.tags.length > 0 ? `<div class="game-tags">${game.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>` : ''}
      `;

      // Adiciona capa se existir
      if (game.localCoverPath && window.sagileExtensions) {
        window.sagileExtensions.toFileUrl(game.localCoverPath).then(fr => {
          if (!fr.ok) return;
          const fallback = tile.querySelector('.home-app-library-cover-fallback');
          const img = document.createElement('img');
          img.className = 'home-app-library-cover';
          img.src = fr.url;
          img.alt = game.nome;
          if (fallback) {
            fallback.style.display = 'none';
            fallback.parentNode.insertBefore(img, fallback);
          }
        });
      }

      tile.onclick = () => launchGame(game);
      grid.appendChild(tile);
    });

    // Adiciona estilos para badges e tags
    if (!document.getElementById('gameStatsStyles')) {
      const style = document.createElement('style');
      style.id = 'gameStatsStyles';
      style.textContent = `
        .playtime-badge {
          position: absolute;
          bottom: 8px;
          right: 8px;
          background: rgba(0,212,255,0.9);
          color: #000;
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 11px;
          font-weight: 700;
          z-index: 2;
        }
        .game-tags {
          display: flex;
          gap: 4px;
          flex-wrap: wrap;
          margin-top: 4px;
        }
        .game-tags .tag {
          background: rgba(139,0,255,0.2);
          border: 1px solid rgba(139,0,255,0.4);
          color: var(--neon-purple);
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 10px;
          font-weight: 600;
        }
      `;
      document.head.appendChild(style);
    }
  }

  /**
   * Formata tempo de jogo
   */
  function formatPlaytime(minutes) {
    if (!minutes || minutes < 1) return '0min';
    minutes = Math.floor(minutes);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}min`;
  }

  /**
   * Lança um jogo
   */
  async function launchGame(game) {
    if (!window.sagileExtensions) return;

    try {
      const result = await window.sagileExtensions.launchItem({
        path: game.caminhoExe,
        type: game.type || 'exe',
        gameId: window.GameData ? window.GameData.gameIdFromItem({ path: game.caminhoExe }) : game.gameId,
        displayName: game.nome
      });

      if (result.ok) {
        console.log('[gameStats] Jogo lançado:', game.nome);
      }
    } catch (err) {
      console.error('[gameStats] Erro ao lançar jogo:', err);
      alert('Erro ao abrir o jogo: ' + err.message);
    }
  }

  /**
   * Atualiza seção de dados de progresso
   */
  async function updateProgressSection() {
    if (!window.sagileExtensions) return;

    try {
      const statsResult = await window.sagileExtensions.getGameStats();
      if (!statsResult.ok) return;

      const stats = statsResult.stats;
      
      // Atualiza jogo mais jogado
      const mostPlayedEl = document.getElementById('progressMostPlayed');
      if (mostPlayedEl && stats.mostPlayedGame) {
        mostPlayedEl.textContent = `${stats.mostPlayedGame.nome} (${stats.mostPlayedGame.tempo})`;
      }

      // Atualiza total de jogos
      const totalGamesEl = document.getElementById('progressTotalGames');
      if (totalGamesEl) {
        totalGamesEl.textContent = stats.totalGames || 0;
      }

      // Atualiza tempo total
      const totalTimeEl = document.getElementById('progressTotalTime');
      if (totalTimeEl) {
        totalTimeEl.textContent = formatPlaytime(stats.totalPlaytime || 0);
      }

      // Atualiza jogos multiplayer
      const multiplayerEl = document.getElementById('progressMultiplayer');
      if (multiplayerEl) {
        multiplayerEl.textContent = stats.multiplayerCount || 0;
      }
    } catch (err) {
      console.error('[gameStats] Erro ao atualizar progresso:', err);
    }
  }

  /**
   * Adiciona tag a um jogo
   */
  window.addGameTag = async function(gameId, tag) {
    if (!window.sagileExtensions || !tag) return;

    try {
      const result = await window.sagileExtensions.addTag(gameId, tag);
      if (result.ok) {
        await loadAllGames();
        await applyFilter(currentFilter);
        showToast(`Tag "${tag}" adicionada`, 'success');
      }
    } catch (err) {
      console.error('[gameStats] Erro ao adicionar tag:', err);
    }
  };

  /**
   * Remove tag de um jogo
   */
  window.removeGameTag = async function(gameId, tag) {
    if (!window.sagileExtensions) return;

    try {
      const result = await window.sagileExtensions.removeTag(gameId, tag);
      if (result.ok) {
        await loadAllGames();
        await applyFilter(currentFilter);
        showToast(`Tag "${tag}" removida`, 'info');
      }
    } catch (err) {
      console.error('[gameStats] Erro ao remover tag:', err);
    }
  };

  /**
   * Abre modal para adicionar tag
   */
  window.openAddTagModal = function(gameId, gameName) {
    const tag = prompt(`Adicionar tag para "${gameName}":\n\nExemplos: multiplayer, singleplayer, rpg, ação`);
    if (tag && tag.trim()) {
      window.addGameTag(gameId, tag.trim().toLowerCase());
    }
  };

  // Inicializa quando o DOM estiver pronto
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGameStats);
  } else {
    initGameStats();
  }

  // Exporta funções globais
  window.GameStatsUI = {
    init: initGameStats,
    applyFilter,
    updateProgressSection,
    loadAllGames
  };
})();
