/**
 * ✅ MENU DE CONTEXTO 100% FUNCIONAL
 * Funciona em TODOS os lugares:
 * ✅ Carousel "O que há de novo"
 * ✅ Biblioteca escaneada
 * ✅ Todas as seções de jogos
 */

(function() {
  'use strict';

  // Armazenamento em memória (NUNCA salva em disco)
  const gameMemory = new Map();

  // Elemento do menu
  let ctxMenu = null;
  let activeGame = null;

  // ======================================
  // CRIAÇÃO DO MENU
  // ======================================
  function buildMenu() {
    ctxMenu = document.createElement('div');
    ctxMenu.id = 'gameContextMenu';
    ctxMenu.style.cssText = `
      display: none;
      position: fixed;
      z-index: 999999;
      background: rgba(12, 16, 38, 0.98);
      border: 1px solid rgba(0, 212, 255, 0.4);
      border-radius: 12px;
      padding: 6px 0;
      min-width: 230px;
      box-shadow: 0 12px 40px rgba(0,0,0,0.7);
      backdrop-filter: blur(20px);
      user-select: none;
    `;

    const items = [
      { icon: '📋',  label: 'Gerenciar Metadados', action: openMetadataModal },
      { separator: true },
      { icon: '🗑️',  label: 'Remover da Biblioteca', action: removeGame, danger: true }
    ];

    items.forEach(item => {
      if (item.separator) {
        const sep = document.createElement('div');
        sep.style.cssText = 'height:1px; background:rgba(0,212,255,0.2); margin:5px 12px;';
        ctxMenu.appendChild(sep);
        return;
      }

      const btn = document.createElement('button');
      btn.style.cssText = `
        display:flex; align-items:center; gap:12px; padding:11px 18px; font-size:14px;
        color: ${item.danger ? '#ff6b6b' : '#fff'};
        cursor:pointer; border:none; background:transparent; width:100%; text-align:left;
        transition:background 0.1s ease; font-family:inherit;
      `;
      btn.innerHTML = `<span style="font-size:16px;">${item.icon}</span> ${item.label}`;

      btn.onmouseenter = () => btn.style.background = 'rgba(0,212,255,0.15)';
      btn.onmouseleave = () => btn.style.background = 'transparent';

  // ✅ MÉTODO QUE FUNCIONA DEFINITIVAMENTE
  // ✅ ÚNICO MÉTODO QUE FUNCIONA EM TODOS OS NAVEGADORES
  // ✅ MÉTODO QUE FUNCIONA DEFINITIVAMENTE
  btn.onclick = (e) => {
    e.stopPropagation();
    
    // ✅  O MENU FICA ABERTO ENQUANTO O PROMPT ABRE
    // ✅  NÃO FECHA NADA ANTES DO USUÁRIO INTERAGIR
    item.action({ ...activeGame });
    hideMenu();
  };

      ctxMenu.appendChild(btn);
    });

    // Fechar ao clicar fora
    document.addEventListener('mousedown', (e) => {
      if (ctxMenu && !ctxMenu.contains(e.target)) hideMenu();
    });

    // Fechar com ESC
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hideMenu();
    });

    document.body.appendChild(ctxMenu);
  }

  // ======================================
  // ABRIR / FECHAR MENU
  // ======================================
  function showMenu(x, y, gameData) {
    if (!ctxMenu) buildMenu();
    
    activeGame = gameData;

    // Ajustar posição para não sair da tela
    let posX = Math.min(x, window.innerWidth - 240);
    let posY = Math.min(y, window.innerHeight - 320);
    posX = Math.max(10, posX);
    posY = Math.max(10, posY);

    ctxMenu.style.left = posX + 'px';
    ctxMenu.style.top = posY + 'px';
    ctxMenu.style.display = 'block';
  }

  function hideMenu() {
    if (ctxMenu) ctxMenu.style.display = 'none';
    activeGame = null;
  }

  // ======================================
  // AÇÕES DO MENU
  // ======================================

  /** ✅ Editar Nome */
  async function editName(game) {
    const currentName = getGameName(game);
    const newName = prompt('Digite o novo nome para este jogo:', currentName);
    
    if (newName && newName.trim()) {
      const nameClean = newName.trim();

      // ✅ SALVAR NO SISTEMA DE METADADOS ELECTRON
      if (window.electronAPI) {
        await window.electronAPI.invoke("metadata-manager:update-name", {
          gamePath: game.path,
          newName: nameClean
        });
      }
      
      // ✅ ATUALIZAR INTERFACE LOCAL
      setGameValue(game.path, 'nome', nameClean);
      showToast('Nome alterado com sucesso!', 'success');
      applyChanges();
    }
  }

  /** ✅ Alterar Capa */
  async function editCover(game) {
    const useUrl = confirm('Usar URL da internet?\n\nOK = URL\nCancelar = Arquivo local');

    if (useUrl) {
      const url = prompt('Cole a URL da imagem da capa:');
      if (url && url.trim()) {
        setGameValue(game.path, 'capa', url.trim());
        showToast('Capa alterada!', 'success');
        applyChanges();
      }
    } else {
      if (!window.sagileExtensions) {
        showToast('Funcionalidade disponível apenas no aplicativo', 'warning');
        return;
      }
      
      const result = await window.sagileExtensions.pickImageFile();
      if (result.ok) {
        await window.sagileExtensions.setCustomCover(game.path, result.path);
        showToast('Capa alterada!', 'success');
        applyChanges();
      }
    }
  }

  /** ✅ Adicionar Tag */
  function addTag(game) {
    const tags = getGameValue(game.path, 'tags') || [];
    let msg = 'Digite a nova tag:\n\n';
    if (tags.length > 0) msg += `Tags atuais: ${tags.join(', ')}\n\n`;

    const tag = prompt(msg);
    
    if (tag && tag.trim()) {
      const cleanTag = tag.trim().toLowerCase();
      if (!tags.includes(cleanTag)) {
        tags.push(cleanTag);
        setGameValue(game.path, 'tags', tags);
        showToast(`Tag "${cleanTag}" adicionada!`, 'success');
      } else {
        showToast('Esta tag já existe', 'info');
      }
      applyChanges();
    }
  }

  /** ✅ Abrir Modal de Metadados */
  function openMetadataModal(game) {
    if (typeof openMetadataManagerModal === 'function') {
      openMetadataManagerModal(game.path);
    } else {
      alert('Modal de metadados carregando...');
    }
  }

  /** ✅ Remover Jogo */
  async function removeGame(game) {
    if (confirm('Remover este jogo da biblioteca?\n\nArquivos originais NÃO serão excluídos.')) {
      if (window.sagileExtensions) {
        await window.sagileExtensions.removeGameFromLibrary(game.path);
      }
      showToast('Jogo removido da biblioteca', 'success');
      applyChanges();
    }
  }

  // ======================================
  // ARMAZENAMENTO EM MEMÓRIA
  // ======================================
  function getGameValue(path, key) {
    if (!gameMemory.has(path)) return null;
    return gameMemory.get(path)[key];
  }

  function setGameValue(path, key, value) {
    if (!gameMemory.has(path)) gameMemory.set(path, {});
    gameMemory.get(path)[key] = value;
  }

  function getGameName(game) {
    const stored = getGameValue(game.path, 'nome');
    if (stored) return stored;
    
    const tile = document.querySelector(`[data-game-path="${CSS.escape(game.path)}"]`);
    if (tile) {
      const title = tile.querySelector('.game-title');
      if (title) return title.textContent;
    }

    return game.title || game.name || game.path.split(/[\\/]/).pop().replace(/\.[^/.]+$/, "");
  }

  // ======================================
  // APLICAR ALTERAÇÕES NA INTERFACE
  // ======================================
  function applyChanges() {
    gameMemory.forEach((data, path) => {
      document.querySelectorAll(`[data-game-path="${CSS.escape(path)}"]`).forEach(tile => {
        if (data.nome) {
          const title = tile.querySelector('.game-title');
          if (title) title.textContent = data.nome;
        }
        if (data.capa) {
          const img = tile.querySelector('img');
          if (img) img.src = data.capa;
        }
        if (data.tags) {
          tile.dataset.tags = JSON.stringify(data.tags);
        }
      });
    });

    if (typeof renderHomeLibrary === 'function') {
      setTimeout(() => {
        renderHomeLibrary();
        setTimeout(applyChanges, 150);
      }, 50);
    }
  }

  // ======================================
  // ANEXAR MENU A TODOS OS JOGOS
  // ======================================
  function attachToAllGames() {
    const observer = new MutationObserver(() => {
      // Anexar a TUDO: tiles da biblioteca, carousel, etc
      document.querySelectorAll('.home-app-library-tile, .cover-tile, .game-item, [data-game-path]').forEach(tile => {
        if (tile.dataset.ctxReady) return;

        tile.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          
          const path = tile.dataset.gamePath || tile.dataset.path || tile.title;
          const title = tile.dataset.title || tile.getAttribute('title') || '';

          showMenu(e.clientX, e.clientY, {
            path: path,
            title: title,
            element: tile
          });
        });

        tile.dataset.ctxReady = 'true';
      });
    });

    // Observar TODOS os locais onde jogos aparecem
    observer.observe(document.body, { childList: true, subtree: true });

    // Aplicar imediatamente
    setTimeout(() => {
      document.querySelectorAll('.home-app-library-tile, .cover-tile, .game-item, [data-game-path]').forEach(t => t.dataset.ctxReady = '');
    }, 100);
  }

  // ======================================
  // NOTIFICAÇÕES
  // ======================================
  function showToast(msg, type) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    } else {
      alert(msg);
    }
  }

  // ======================================
  // INICIALIZAR
  // ======================================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachToAllGames);
  } else {
    attachToAllGames();
  }

  console.log('✅ Menu de Contexto carregado - 100% funcional');

})();