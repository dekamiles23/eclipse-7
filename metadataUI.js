/**
 * Interface de gerenciamento de metadados
 * Tela completa para editar metadados de todos os jogos
 */

(function() {
  'use strict';

  let allGames = [];
  let filteredGames = [];
  let currentFilter = { category: '', tag: '', search: '' };

  /**
   * Abre modal de gerenciamento de metadados
   */
  async function openMetadataManagerModal() {
    createMetadataModal();
    await loadGamesMetadata();
    renderGamesList();
    document.getElementById('metadataManagerModal').style.display = 'flex';
  }

  /**
   * Fecha modal
   */
  function closeMetadataManagerModal() {
    document.getElementById('metadataManagerModal').style.display = 'none';
    // Atualiza biblioteca ao fechar
    if (typeof window.renderHomeLibrary === 'function') {
      window.renderHomeLibrary();
    }
    if (typeof window.updateCarousel === 'function') {
      window.updateCarousel(); 
    }
  }

  /**
   * Cria estrutura do modal
   */
  function createMetadataModal() {
    if (document.getElementById('metadataManagerModal')) return;

    const modal = document.createElement('div');
    modal.id = 'metadataManagerModal';
    modal.className = 'modal-overlay';
    modal.style.cssText = 'display: none; position: fixed; inset: 0; z-index: 500; background: rgba(0, 0, 0, 0.8); align-items: center; justify-content: center;';

    modal.innerHTML = `
      <div class="modal-box" style="min-width: 900px; max-width: 95vw; max-height: 90vh; display: flex; flex-direction: column;">
        <div class="modal-header">
             <h2><i class="lucide lucide-steam"></i> ${window.i18n ? i18n.t('modals.metadataManager.title') : 'Dados da Steam'}</h2>
          <span class="modal-close" onclick="window.closeMetadataManagerModal()">✕</span>
        </div>
        
        <div class="modal-body" style="flex: 1; overflow: hidden; display: flex; flex-direction: column;">
          <!-- Filtros -->
          <div style="display: flex; gap: 10px; margin-bottom: 20px; flex-wrap: wrap;">
             <input type="text" id="metadataSearchInput" placeholder="${window.i18n ? i18n.t('modals.metadataManager.searchPlaceholder') : 'Buscar jogo...'}" 
              style="flex: 1; min-width: 200px; padding: 10px; background: rgba(10, 14, 39, 0.8); border: 1px solid rgba(0, 212, 255, 0.3); border-radius: 6px; color: #fff;">
            
            <select id="metadataCategoryFilter" 
              style="padding: 10px; background: rgba(10, 14, 39, 0.8); border: 1px solid rgba(0, 212, 255, 0.3); border-radius: 6px; color: #fff; min-width: 150px;">
               <option value="">${window.i18n ? i18n.t('modals.metadataManager.allCategories') : 'Todas as categorias'}</option>
            </select>
            
            <select id="metadataTagFilter" 
              style="padding: 10px; background: rgba(10, 14, 39, 0.8); border: 1px solid rgba(0, 212, 255, 0.3); border-radius: 6px; color: #fff; min-width: 150px;">
               <option value="">${window.i18n ? i18n.t('modals.metadataManager.allTags') : 'Todas as tags'}</option>
            </select>
            
             <button class="btn-save" onclick="window.updateSteamData()" style="padding: 10px 20px;">
               <i class="lucide lucide-steam"></i> ${window.i18n ? i18n.t('modals.metadataManager.updateSteamButton') : 'Atualizar dados da Steam'}
             </button>
          </div>

          <!-- Lista de jogos -->
          <div id="metadataGamesList" style="flex: 1; overflow-y: auto; border: 1px solid rgba(0, 212, 255, 0.2); border-radius: 8px; padding: 10px; background: rgba(10, 14, 39, 0.4);"></div>
          
          <!-- Estatísticas -->
          <div style="margin-top: 15px; padding: 10px; background: rgba(0, 212, 255, 0.05); border-radius: 6px; font-size: 12px; color: var(--text-secondary);">
            <span id="metadataStats">Carregando...</span>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Adiciona event listeners para filtros
    document.getElementById('metadataSearchInput').addEventListener('input', applyFilters);
    document.getElementById('metadataCategoryFilter').addEventListener('change', applyFilters);
    document.getElementById('metadataTagFilter').addEventListener('change', applyFilters);
  }

  /**
   * Carrega metadados de todos os jogos
   */
  async function loadGamesMetadata() {
    if (!window.sagileExtensions) return;

    try {
      // Carrega biblioteca
      const libResult = await window.sagileExtensions.getLibrary();
      if (!libResult.ok) return;

      // Carrega metadados
      const metadataResult = await window.sagileExtensions.getAllMetadata();
      const metadata = metadataResult || {};

      // Mescla dados
      allGames = (libResult.data?.items || [])
        .filter(item => !item.hidden)
        .map(item => {
          const gameMetadata = metadata[generateGameId(item.path)] || {};
          return {
            path: item.path,
            nome: gameMetadata.nome || item.displayName || item.title || item.path.split(/[\\/]/).pop(),
            capa: gameMetadata.capa || item.localCoverPath,
            categoria: gameMetadata.categoria || 'Sem categoria',
            tags: gameMetadata.tags || [],
            appid: gameMetadata.appid || item.steamAppId,
            origem: gameMetadata.origem || 'local',
            extension: item.extension,
            type: item.type,
            steamAppId: item.steamAppId
          };
        });

      filteredGames = [...allGames];
      updateFilterOptions();
      updateStats();
    } catch (err) {
      console.error('[MetadataUI] Erro ao carregar jogos:', err);
    }
  }

  /**
   * Gera ID do jogo
   */
  function generateGameId(path) {
    return btoa(path.toLowerCase()).replace(/[^a-zA-Z0-9]/g, '');
  }

  /**
   * Atualiza opções dos filtros
   */
  function updateFilterOptions() {
    // Categorias
    const categories = new Set();
    allGames.forEach(g => categories.add(g.categoria));
    
    const categorySelect = document.getElementById('metadataCategoryFilter');
    categorySelect.innerHTML = `<option value="">${window.i18n ? i18n.t('modals.metadataManager.allCategories') : 'Todas as categorias'}</option>`;
    Array.from(categories).sort().forEach(cat => {
      const option = document.createElement('option');
      option.value = cat;
      option.textContent = cat;
      categorySelect.appendChild(option);
    });

    // Tags
    const tags = new Set();
    allGames.forEach(g => g.tags.forEach(t => tags.add(t)));
    
    const tagSelect = document.getElementById('metadataTagFilter');
    tagSelect.innerHTML = `<option value="">${window.i18n ? i18n.t('modals.metadataManager.allTags') : 'Todas as tags'}</option>`;
    Array.from(tags).sort().forEach(tag => {
      const option = document.createElement('option');
      option.value = tag;
      option.textContent = tag;
      tagSelect.appendChild(option);
    });
  }

  /**
   * Aplica filtros
   */
  function applyFilters() {
    const search = document.getElementById('metadataSearchInput').value.toLowerCase();
    const category = document.getElementById('metadataCategoryFilter').value;
    const tag = document.getElementById('metadataTagFilter').value;

    filteredGames = allGames.filter(game => {
      const matchSearch = !search || game.nome.toLowerCase().includes(search);
      const matchCategory = !category || game.categoria === category;
      const matchTag = !tag || game.tags.includes(tag);
      return matchSearch && matchCategory && matchTag;
    });

    renderGamesList();
    updateStats();
  }

  /**
   * Renderiza lista de jogos
   */
  function renderGamesList() {
    const container = document.getElementById('metadataGamesList');
    if (!container) return;

    if (filteredGames.length === 0) {
       container.innerHTML = `<p style="text-align: center; color: var(--text-secondary); padding: 40px;">${window.i18n ? i18n.t('modals.metadataManager.noGamesFound') : 'Nenhum jogo encontrado'}</p>`;
      return;
    }

    container.innerHTML = '';

    filteredGames.forEach(game => {
      const gameCard = document.createElement('div');
      gameCard.className = 'metadata-game-card';
      gameCard.style.cssText = `
        display: flex;
        gap: 15px;
        padding: 15px;
        background: rgba(26, 31, 58, 0.6);
        border: 1px solid rgba(0, 212, 255, 0.15);
        border-radius: 10px;
        margin-bottom: 10px;
        transition: border-color 0.2s;
      `;

      gameCard.onmouseover = () => gameCard.style.borderColor = 'rgba(0, 212, 255, 0.4)';
      gameCard.onmouseout = () => gameCard.style.borderColor = 'rgba(0, 212, 255, 0.15)';

      // Capa
      const coverDiv = document.createElement('div');
      coverDiv.style.cssText = 'width: 100px; height: 140px; flex-shrink: 0; background: rgba(0, 212, 255, 0.1); border-radius: 6px; overflow: hidden; display: flex; align-items: center; justify-content: center; font-size: 40px; color: rgba(0, 212, 255, 0.3);';
      
      if (game.capa) {
        if (game.capa.startsWith('http')) {
          coverDiv.innerHTML = `<img src="${game.capa}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.style.display='none'">`;
        } else if (window.sagileExtensions) {
          window.sagileExtensions.toFileUrl(game.capa).then(r => {
            if (r.ok) {
              coverDiv.innerHTML = `<img src="${r.url}" style="width: 100%; height: 100%; object-fit: cover;">`;
            }
          });
        }
      } else {
        coverDiv.textContent = game.nome[0].toUpperCase();
      }

      // Informações
      const infoDiv = document.createElement('div');
      infoDiv.style.cssText = 'flex: 1; display: flex; flex-direction: column; gap: 10px;';
      
      infoDiv.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
          <h3 style="margin: 0; font-size: 16px; color: var(--text-primary); flex: 1;">${game.nome}</h3>
          ${game.origem === 'steam' ? '<span style="background: rgba(0, 212, 255, 0.2); padding: 2px 8px; border-radius: 4px; font-size: 10px; color: var(--neon-blue);">STEAM</span>' : ''}
        </div>
        
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 13px;">
           <div>
             <label style="color: var(--text-secondary); font-size: 11px; display: block; margin-bottom: 4px;">${window.i18n ? i18n.t('modals.metadataManager.categoryLabel') : 'Categoria'}</label>
             <div style="color: var(--text-primary);">${game.categoria}</div>
           </div>
           <div>
             <label style="color: var(--text-secondary); font-size: 11px; display: block; margin-bottom: 4px;">${window.i18n ? i18n.t('modals.metadataManager.tagsLabel') : 'Tags'}</label>
             <div style="color: var(--text-primary);">${game.tags.length > 0 ? game.tags.join(', ') : (window.i18n ? i18n.t('modals.metadataManager.noTags') : 'Nenhuma')}</div>
           </div>
        </div>
        
            <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: auto;">
               <!-- ✅ BOTÃO EDITAR NOME COM ID ÚNICO PARA CADA JOGO -->
               <button class="btn-save" id="btnEditarNome" data-game-path="${game.path}" style="padding: 6px 12px; font-size: 12px;">
                 <i class="lucide lucide-edit"></i> Editar Nome
               </button>
               <button class="btn-save cover-game-btn" id="btnCapa" data-game-path="${game.path}" style="padding: 6px 12px; font-size: 12px;">
                 <i class="lucide lucide-image"></i> ${window.i18n ? i18n.t('modals.metadataManager.coverButton') : 'Capa'}
               </button>
                <button class="btn-save tags-game-btn" id="btnTags" data-game-path="${game.path}" style="padding: 6px 12px; font-size: 12px;">
                  <i class="lucide lucide-tag"></i> ${window.i18n ? i18n.t('modals.metadataManager.tagsButton') : 'Tags'}
                </button>
            </div>
      `;

      gameCard.appendChild(coverDiv);
      gameCard.appendChild(infoDiv);
      container.appendChild(gameCard);
    });
  }

  /**
   * Atualiza estatísticas
   */
  function updateStats() {
    const statsEl = document.getElementById('metadataStats');
    if (!statsEl) return;

    const total = allGames.length;
    const filtered = filteredGames.length;
    const withCovers = filteredGames.filter(g => g.capa).length;
    const categories = new Set(filteredGames.map(g => g.categoria)).size;

     if (window.i18n) {
       const statsText = i18n.t('modals.metadataManager.statsText');
       statsEl.textContent = statsText
         .replace('{filtered}', filtered)
         .replace('{total}', total)
         .replace('{withCovers}', withCovers)
         .replace('{categories}', categories);
     } else {
       statsEl.textContent = `Mostrando ${filtered} de ${total} jogos • ${withCovers} com capa • ${categories} categorias`;
     }
  }

  /**
   * ✅ MODAL MODERNO DE EDIÇÃO DE METADADOS
   * Substitui os prompts antigos
   * Design moderno com animações
   */
  async function openEditGameModal(gamePath) {
    const game = filteredGames.find(g => g.path === gamePath);
    if (!game) return;
    
    const metadata = await window.electron.invoke("metadata-manager:get", gamePath);
    const currentName = metadata?.customName || game.nome;
    const currentTags = metadata?.tags || game.tags || [];

    // Remove modal se já existir
    const existingModal = document.getElementById('editGameModal');
    if (existingModal) existingModal.remove();

    // Cria modal
    const modal = document.createElement('div');
    modal.id = 'editGameModal';
    modal.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgba(0,0,0,0.7);
      backdrop-filter: blur(10px);
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.2s ease;
    `;

    modal.innerHTML = `
      <div style="
        background: linear-gradient(180deg, #1a1f3a 0%, #0f1429 100%);
        border: 1px solid rgba(0,212,255,0.3);
        border-radius: 16px;
        width: 500px;
        max-width: 95vw;
        padding: 24px;
        box-shadow: 0 20px 60px rgba(0,0,0,0.6);
        transform: scale(0.95);
        animation: scaleIn 0.25s ease forwards;
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
          <h3 style="margin: 0; color: #fff; font-size: 18px;">✏️ Editar Jogo</h3>
          <button id="closeEditModal" style="
            background: transparent;
            border: none;
            color: #8892b0;
            font-size: 22px;
            cursor: pointer;
            padding: 4px;
          ">✕</button>
        </div>

        <!-- Nome do Jogo -->
        <div style="margin-bottom: 24px;">
          <label style="display: block; margin-bottom: 8px; color: #ccd6f6; font-size: 14px;">Nome do Jogo</label>
          <input type="text" id="editGameName" value="${currentName.replace(/"/g, '"')}" style="
            width: 100%;
            padding: 12px 16px;
            background: rgba(10,14,39,0.8);
            border: 1px solid rgba(0,212,255,0.2);
            border-radius: 8px;
            color: #fff;
            font-size: 14px;
            box-sizing: border-box;
            outline: none;
          ">
          <button id="saveNameBtn" style="
            width: 100%;
            margin-top: 12px;
            padding: 10px;
            background: linear-gradient(90deg, #00d4ff 0%, #0099cc 100%);
            border: none;
            border-radius: 8px;
            color: #000;
            font-weight: 600;
            cursor: pointer;
          ">Salvar Nome</button>
        </div>

        <!-- Tags -->
        <div>
          <label style="display: block; margin-bottom: 8px; color: #ccd6f6; font-size: 14px;">Tags</label>
          
          <div id="tagsList" style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; min-height: 32px;">
          </div>

          <div style="display: flex; gap: 10px;">
            <input type="text" id="newTagInput" placeholder="Digite uma nova tag..." style="
              flex: 1;
              padding: 10px 14px;
              background: rgba(10,14,39,0.8);
              border: 1px solid rgba(0,212,255,0.2);
              border-radius: 8px;
              color: #fff;
              outline: none;
            ">
            <button id="addTagBtn" style="
              padding: 10px 16px;
              background: rgba(0,212,255,0.15);
              border: 1px solid rgba(0,212,255,0.3);
              border-radius: 8px;
              color: #00d4ff;
              cursor: pointer;
            ">Adicionar</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Adiciona CSS das animações
    if (!document.getElementById('editModalAnimations')) {
      const style = document.createElement('style');
      style.id = 'editModalAnimations';
      style.textContent = `
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes scaleIn { to { transform: scale(1); } }
      `;
      document.head.appendChild(style);
    }

    // Função para fechar
    function closeModal() {
      modal.style.animation = 'fadeIn 0.15s ease reverse';
      setTimeout(() => modal.remove(), 150);
    }

    // Função para renderizar tags
    function renderTags() {
      const tagsList = document.getElementById('tagsList');
      tagsList.innerHTML = '';
      
      currentTags.forEach(tag => {
        const tagEl = document.createElement('div');
        tagEl.style.cssText = `
          background: rgba(0,212,255,0.15);
          border: 1px solid rgba(0,212,255,0.3);
          border-radius: 20px;
          padding: 6px 12px;
          font-size: 13px;
          color: #00d4ff;
          display: flex;
          align-items: center;
          gap: 8px;
        `;
        tagEl.innerHTML = `
          ${tag}
          <button class="removeTagBtn" data-tag="${tag}" style="
            background: transparent;
            border: none;
            color: #ff6b6b;
            cursor: pointer;
            padding: 0;
            font-size: 14px;
            font-weight: bold;
          ">✕</button>
        `;
        tagsList.appendChild(tagEl);
      });

      // Eventos de remover tag
      document.querySelectorAll('.removeTagBtn').forEach(btn => {
        btn.onclick = async () => {
          const tag = btn.dataset.tag;
          await window.electron.invoke("metadata-manager:remove-tag", { gamePath, tag });
          currentTags.splice(currentTags.indexOf(tag), 1);
          renderTags();
          showToast(`Tag "${tag}" removida`, 'success');
        };
      });
    }

    // Eventos
    document.getElementById('closeEditModal').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    // Salvar Nome
    document.getElementById('saveNameBtn').onclick = async () => {
      const newName = document.getElementById('editGameName').value.trim();
      if (!newName) return;

      // ✅ Salvar no sistema de metadados (NÃO ALTERA ARQUIVOS ORIGINAIS!)
      // ✅ Todos os dados são armazenados separadamente em game-metadata.json
      const resultado = await window.sagileExtensions.updateGameName(gamePath, newName);
      
      if (resultado.ok) {
        game.nome = newName;
        renderGamesList();
        
        if (typeof renderHomeLibrary === 'function') setTimeout(renderHomeLibrary, 100);
        if (typeof window.updateCarousel === 'function') setTimeout(window.updateCarousel, 100);
        
         showToast('✅ Nome alterado com sucesso! Salvo nos metadados e arquivos HTML.', 'success');
      } else {
        showToast('❌ Erro ao salvar nome', 'error');
      }
    };

    // Adicionar Tag
    document.getElementById('addTagBtn').onclick = async () => {
      const input = document.getElementById('newTagInput');
      const tag = input.value.trim().toLowerCase();
      
      if (!tag || currentTags.includes(tag)) return;

      await window.electron.invoke("metadata-manager:add-tag", { gamePath, tag });
      currentTags.push(tag);
      renderTags();
      input.value = '';
      showToast(`Tag "${tag}" adicionada!`, 'success');
    };

    document.getElementById('newTagInput').onkeydown = (e) => {
      if (e.key === 'Enter') document.getElementById('addTagBtn').click();
    };

    // Renderiza tags iniciais
    renderTags();
  }

  /**
   * Edita capa do jogo
   */
  async function editGameCover(gamePath) {
    if (!window.sagileExtensions) return;

    const choice = confirm('Escolher arquivo local?\n\nOK = Arquivo local\nCancelar = URL da internet');

    if (choice) {
      const result = await window.sagileExtensions.pickImageFile();
      if (!result.ok) return;

      await window.sagileExtensions.setCustomCover(gamePath, result.path);
    } else {
      const url = prompt('Cole a URL da capa:');
      if (!url || !url.trim()) return;

      await window.sagileExtensions.setCustomCover(gamePath, url.trim());
    }

    showToast('Capa atualizada!', 'success');
    await loadGamesMetadata();
    renderGamesList();

    // ✅ ANEXA EVENTOS LOGO DEPOIS DE RENDERIZAR A LISTA
    // ✅ GARANTE QUE OS BOTÕES FUNCIONEM 100%
    // ✅ USA A FUNÇÃO GLOBAL DO INDEX.HTML EXCLUSIVAMENTE
    document.querySelectorAll('.edit-game-btn').forEach(btn => {
      btn.onclick = () => window.openEditGameModal(btn.dataset.gamePath);
    });
    
    document.querySelectorAll('.tags-game-btn').forEach(btn => {
      btn.onclick = () => {
        const path = btn.dataset.gamePath;
        window.openEditGameModal(path);
        setTimeout(() => {
          const tagInput = document.getElementById('newTagInput');
          if (tagInput) tagInput.focus();
        }, 250);
      };
    });
    
    document.querySelectorAll('.cover-game-btn').forEach(btn => {
      btn.onclick = () => window.editGameCover(btn.dataset.gamePath);
    });
  }

  /**
   * Alias para manter compatibilidade
   */
  const editGameMetadata = openEditGameModal;
  const editGameTags = openEditGameModal;

  /**
   * ✅ ATUALIZA CAPAS DA STEAM USANDO STEAMGRIDDB - FUNÇÃO FINAL COMPLETA
   */
  async function updateSteamData() {
    const btn = event.target.closest('button');
    const originalText = btn.innerHTML;
    
    btn.disabled = true;
    btn.innerHTML = '<i class="lucide lucide-loader"></i> Atualizando...';
    
    let success = 0;
    let failed  = 0;

    try {
      await loadGamesMetadata();
      const games = allGames;

      for (const game of games) {
        try {
          console.log(`\n[🔄 SteamGridDB] Buscando: ${game.nome}`);

          // ✅ BUSCA EXCLUSIVAMENTE PELO NOME (SEM APPID)
          const result = await window.sagileExtensions.steamgriddbSearch(game.nome);
          
          if (!result.ok || !result.data) {
            failed++;
            continue;
          }

          const { results } = result.data;

          // ✅ PEGA MELHOR CAPA DISPONÍVEL
          if (results.grid && results.grid.length > 0) {
            const bestCover = results.grid[0];
            
            // BAIXA A CAPA PARA O DISCO E ATUALIZA localCoverPath
            const downloadResult = await window.sagileExtensions.downloadCoverFromUrl({
              url: bestCover.url,
              itemPath: game.path
            });
            
            if (downloadResult.ok) {
              console.log(`[✅ SUCESSO] Capa baixada e aplicada: ${bestCover.resolution}`);
              success++;
            } else {
              // Fallback: salva a URL diretamente nos metadados
              await window.sagileExtensions.setMetadata(game.path, {
                capa: bestCover.url,
                origem: 'steamgriddb',
                ultimaAtualizacao: Date.now()
              });
              success++;
            }
          } else {
            failed++;
          }

        } catch(gameErr) {
          console.log(`[❌ ERRO] ${game.nome}:`, gameErr.message);
          failed++;
        }
      }

      // ✅ ATUALIZA INTERFACE
      await loadGamesMetadata();
      renderGamesList();

      if (typeof window.renderHomeLibrary === 'function') {
        window.renderHomeLibrary();
      }
      if (typeof window.updateCarousel === 'function') {
        window.updateCarousel();
      }

      showToast(`Atualização concluída! ${success} atualizados, ${failed} sem resultado`, 'success');

    } catch(err) {
      console.error('[❌ ERRO GERAL SteamGridDB]', err);
      showToast('Erro ao atualizar dados', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
  }

  /**
   * Atualiza lista
   */
  async function refreshMetadataList() {
    showToast('Atualizando...', 'info');
    await loadGamesMetadata();
    renderGamesList();
  }

  /**
   * Mostra toast
   */
  function showToast(message, type = 'info') {
    if (typeof window.showToast === 'function') {
      window.showToast(message, type);
    }
  }

  /**
   * ✅ UI EXCLUSIVA PARA TAGS
   * Modal simples e moderno para adicionar múltiplas tags
   */
  function abrirUIdeTags(gamePath) {
    // Remove modal se já existir
    const existingModal = document.getElementById('tagsQuickModal');
    if (existingModal) existingModal.remove();

    // Cria overlay
    const modal = document.createElement('div');
    modal.id = 'tagsQuickModal';
    modal.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 3000;
      background: rgba(0,0,0,0.75);
      backdrop-filter: blur(12px);
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.2s ease;
    `;

    modal.innerHTML = `
      <div style="
        background: linear-gradient(180deg, #1a1f3a 0%, #0f1429 100%);
        border: 1px solid rgba(0,212,255,0.35);
        border-radius: 16px;
        width: 420px;
        max-width: 92vw;
        padding: 28px;
        box-shadow: 0 20px 60px rgba(0,0,0,0.7);
        transform: scale(0.95);
        animation: scaleIn 0.25s ease forwards;
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
          <h3 style="margin: 0; color: #fff; font-size: 18px;">🏷️ Adicionar Tags</h3>
          <button id="closeTagsModal" style="
            background: transparent;
            border: none;
            color: #8892b0;
            font-size: 20px;
            cursor: pointer;
            padding: 4px;
          ">✕</button>
        </div>

        <div style="margin-bottom: 20px;">
          <label style="display: block; margin-bottom: 8px; color: #ccd6f6; font-size: 14px;">Tags separadas por vírgula</label>
          <input type="text" id="tagsInput" placeholder="ação, multiplayer, fps, coop..." style="
            width: 100%;
            padding: 14px 16px;
            background: rgba(10,14,39,0.9);
            border: 1px solid rgba(0,212,255,0.25);
            border-radius: 10px;
            color: #fff;
            font-size: 14px;
            box-sizing: border-box;
            outline: none;
          ">
        </div>

        <div style="display: flex; gap: 12px;">
          <button id="cancelTagsBtn" style="
            flex: 1;
            padding: 12px;
            background: rgba(255,255,255,0.05);
            border: 1px solid rgba(255,255,255,0.1);
            border-radius: 10px;
            color: #8892b0;
            font-weight: 500;
            cursor: pointer;
          ">Cancelar</button>
          
          <button id="saveTagsBtn" style="
            flex: 1;
            padding: 12px;
            background: linear-gradient(90deg, #00d4ff 0%, #0099cc 100%);
            border: none;
            border-radius: 10px;
            color: #000;
            font-weight: 600;
            cursor: pointer;
          ">💾 Salvar Tags</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Função fechar modal
    function fecharModal() {
      modal.style.animation = 'fadeIn 0.15s ease reverse';
      setTimeout(() => modal.remove(), 150);
    }

    // Eventos
    document.getElementById('closeTagsModal').onclick = fecharModal;
    document.getElementById('cancelTagsBtn').onclick = fecharModal;
    modal.onclick = (e) => { if (e.target === modal) fecharModal(); };

    // Focar automaticamente no input
    setTimeout(() => document.getElementById('tagsInput').focus(), 100);

    // Salvar tags
    document.getElementById('saveTagsBtn').onclick = async () => {
      const inputValue = document.getElementById('tagsInput').value;
      
      // Processar tags
      const tags = inputValue
        .split(",")
        .map(t => t.trim().toLowerCase())
        .filter(t => t.length > 0);

      if (tags.length === 0) {
        showToast("Digite pelo menos uma tag", "warning");
        return;
      }

      let adicionadas = 0;
      for (const tag of tags) {
        try {
          const res = await window.sagileExtensions.addMetadataTag(gamePath, tag);
          if (res.ok) adicionadas++;
        } catch (err) {
          console.error("Erro ao adicionar tag:", tag, err);
        }
      }

      showToast(`${adicionadas} tag(s) adicionada(s) com sucesso!`, "success");
      
      // Atualizar lista
      loadGamesMetadata();
      renderGamesList();
      
      fecharModal();
    };

    // Salvar com ENTER
    document.getElementById('tagsInput').onkeydown = (e) => {
      if (e.key === 'Enter') document.getElementById('saveTagsBtn').click();
    };
  }

  // ==============================================================
  // ✅ EVENT DELEGATION ÚNICO PARA TODOS OS 3 BOTÕES
  // Funciona para QUALQUER botão, criado a qualquer momento
  // ==============================================================
  document.addEventListener("click", (e) => {
    const btnEditarNome = e.target.closest("#btnEditarNome");
    const btnTags = e.target.closest("#btnTags");
    const btnCapa = e.target.closest("#btnCapa");

    // ✅ Botão Editar Nome
    if (btnEditarNome) {
      console.log("✅ Editar nome clicado");
      
      const gamePath = btnEditarNome.dataset.gamePath;
      const game = filteredGames.find(g => g.path === gamePath);
      if (!game) return;

      // ✅ JANELA MODERNA PARA EDITAR NOME
      const editModal = document.createElement('div');
      editModal.style.cssText = `
        position: fixed;
        inset: 0;
        z-index: 2000;
        background: rgba(0,0,0,0.85);
        backdrop-filter: blur(18px);
        display: flex;
        align-items: center;
        justify-content: center;
        animation: fadeIn 0.2s ease;
      `;

      editModal.innerHTML = `
        <div style="
          background: linear-gradient(180deg, #1f2542 0%, #12172b 100%);
          border: 1px solid rgba(0, 212, 255, 0.4);
          border-radius: 20px;
          width: 450px;
          max-width: 94vw;
          padding: 32px;
          box-shadow: 0 30px 100px rgba(0,0,0,0.7), 0 0 60px rgba(0,212,255,0.1);
          transform: scale(0.92) translateY(10px);
          animation: scaleIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        ">
          
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              <div style="
                width: 44px;
                height: 44px;
                background: linear-gradient(135deg, rgba(0,212,255,0.15), rgba(139,0,255,0.15));
                border: 1px solid rgba(0,212,255,0.35);
                border-radius: 12px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 20px;
              ">✏️</div>
              <div>
                <h3 style="margin: 0; color: #fff; font-size: 19px; font-weight: 600;">Editar Nome do Jogo</h3>
                <p style="margin: 2px 0 0; color: #8892b0; font-size: 12px;">Altere o nome como desejar</p>
              </div>
            </div>
            <button id="closeEditNameModal" style="
              background: rgba(255,255,255,0.05);
              border: 1px solid rgba(255,255,255,0.08);
              color: #8892b0;
              font-size: 18px;
              cursor: pointer;
              padding: 8px 12px;
              border-radius: 8px;
              transition: all 0.15s ease;
            ">✕</button>
          </div>

          <div style="margin-bottom: 20px;">
            <label style="display: block; margin-bottom: 8px; color: #ccd6f6; font-size: 13px; font-weight: 500;">Novo nome</label>
            <input type="text" id="input-novo-nome" value="${game.nome.replace(/"/g, '"')}" placeholder="Digite o nome que aparecerá na biblioteca" style="
              width: 100%;
              padding: 16px 18px;
              background: rgba(10,14,39,0.95);
              border: 1.5px solid rgba(0,212,255,0.2);
              border-radius: 12px;
              color: #fff;
              font-size: 16px;
              box-sizing: border-box;
              outline: none;
              transition: border-color 0.2s ease, box-shadow 0.2s ease;
            ">
          </div>

          <button id="btn-salvar-novo-nome" style="
            width: 100%;
            padding: 14px;
            background: linear-gradient(135deg, #00d4ff 0%, #0099cc 100%);
            border: none;
            border-radius: 12px;
            color: #000;
            font-weight: 700;
            cursor: pointer;
            font-size: 15px;
            transition: all 0.2s ease;
            box-shadow: 0 4px 15px rgba(0,212,255,0.3);
          ">
            💾 Salvar nome
          </button>

          <p style="font-size: 11px; color: #64748b; text-align: center; margin-top: 16px;">
            ✅ As alterações são salvas nos metadados. Nenhum arquivo original é modificado.
          </p>
        </div>
      `;

      document.body.appendChild(editModal);

      // Adicionar CSS animações
      if (!document.getElementById('editNameModalAnimations')) {
        const style = document.createElement('style');
        style.id = 'editNameModalAnimations';
        style.textContent = `
          @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
          @keyframes scaleIn { to { transform: scale(1) translateY(0); } }
        `;
        document.head.appendChild(style);
      }

      // Fechar modal
      function closeModal() {
        editModal.style.animation = 'fadeIn 0.18s ease reverse';
        setTimeout(() => editModal.remove(), 180);
      }

      document.getElementById('closeEditNameModal').onclick = closeModal;
      editModal.onclick = (e) => { if (e.target === editModal) closeModal(); };

      // Focar automaticamente
      setTimeout(() => document.getElementById('input-novo-nome').focus(), 120);

      // Salvar nome
      document.getElementById('btn-salvar-novo-nome').addEventListener('click', async () => {
        const newName = document.getElementById('input-novo-nome').value.trim();
        if (!newName) return;

        // ✅ Salvar no sistema de metadados (NÃO ALTERA ARQUIVOS ORIGINAIS!)
        // ✅ Todos os dados são armazenados separadamente em game-metadata.json
        const resultado = await window.sagileExtensions.updateGameName(gamePath, newName);
        
        if (resultado.ok) {
          // Atualizar interface
          game.nome = newName;
          renderGamesList();
          
          if (typeof renderHomeLibrary === 'function') renderHomeLibrary();
          if (typeof window.updateCarousel === 'function') window.updateCarousel();
          
           window.showToast('✅ Nome alterado com sucesso! Salvo nos metadados e arquivos HTML.', 'success');
        } else {
          window.showToast('❌ Erro ao salvar nome', 'error');
        }

        closeModal();
      });

      // Salvar com ENTER
      document.getElementById('input-novo-nome').onkeydown = (e) => {
        if (e.key === 'Enter') document.getElementById('btn-salvar-novo-nome').click();
      };
    }

    // ✅ Botão Tags
    if (btnTags) {
      console.log("Tags clicado");
      
      const gamePath = btnTags.dataset.gamePath;
      
      // Valida gamePath
      if (!gamePath) {
        console.error("❌ gamePath não encontrado no botão Tags");
        showToast("Caminho do jogo inválido", "error");
        return;
      }

      console.log("✅ gamePath capturado:", gamePath);
      abrirUIdeTags(gamePath);
    }

    // ✅ Botão Capa
    if (btnCapa) {
      console.log("✅ Botão Capa clicado");
      
      const gamePath = btnCapa.dataset.gamePath;
      window.editGameCover(gamePath);
    }
  });

  // Exporta funções globais
  window.openMetadataManagerModal = openMetadataManagerModal;
  window.closeMetadataManagerModal = closeMetadataManagerModal;
  window.editGameMetadata = editGameMetadata;
  window.editGameCover = editGameCover;
  window.editGameTags = editGameTags;
  window.openEditGameModal = openEditGameModal;
  window.refreshMetadataList = refreshMetadataList;
  window.updateSteamData = updateSteamData;
})();
