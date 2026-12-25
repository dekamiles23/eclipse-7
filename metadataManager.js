/**
 * Sistema de gerenciamento de metadados de jogos
 * Suporta integração com Steam e edição manual
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const { normalizeName, titleSimilarity } = require('./metadataService');

class MetadataManager {
  constructor(userDataPath) {
    this.userDataPath = userDataPath;
    this.metadataFile = path.join(userDataPath, 'game-metadata.json');
    this.metadata = this.loadMetadata();
  }

  /**
   * Carrega metadados do arquivo JSON
   */
  loadMetadata() {
    try {
      if (fs.existsSync(this.metadataFile)) {
        const data = fs.readFileSync(this.metadataFile, 'utf8');
        return JSON.parse(data);
      }
    } catch (err) {
      console.error('[MetadataManager] Erro ao carregar metadados:', err);
    }
    return {};
  }

  /**
   * Salva metadados no arquivo JSON
   */
  saveMetadata() {
    try {
      const dir = path.dirname(this.metadataFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.metadataFile, JSON.stringify(this.metadata, null, 2), 'utf8');
      return { ok: true };
    } catch (err) {
      console.error('[MetadataManager] Erro ao salvar metadados:', err);
      return { ok: false, error: err.message };
    }
  }

  /**
   * Gera ID único para o jogo baseado no caminho
   */
  generateGameId(gamePath) {
    return Buffer.from(gamePath.toLowerCase()).toString('base64').replace(/[^a-zA-Z0-9]/g, '');
  }

  /**
   * Adiciona ou atualiza metadados de um jogo
   */
  setMetadata(gamePath, metadata) {
    this.metadata = this.loadMetadata();
    const gameId = this.generateGameId(gamePath);
    
    if (!this.metadata[gameId]) {
      this.metadata[gameId] = {
        gameId,
        gamePath,
        appid: null,
        nome: path.basename(gamePath),
        capa: null,
        categoria: 'Sem categoria',
        tags: [],
        origem: 'local',
        dataAdicionado: Date.now()
      };
    }

    // Atualiza apenas campos fornecidos
    Object.keys(metadata).forEach(key => {
      if (metadata[key] !== undefined) {
        this.metadata[gameId][key] = metadata[key];
      }
    });

    this.saveMetadata();
    return { ok: true, metadata: this.metadata[gameId] };
  }

  /**
   * Obtém metadados de um jogo
   */
  getMetadata(gamePath) {
    const gameId = this.generateGameId(gamePath);
    return this.metadata[gameId] || null;
  }

  /**
   * Obtém todos os metadados
   */
  getAllMetadata() {
    return this.metadata;
  }

  /**
   * Remove metadados de um jogo
   */
  removeMetadata(gamePath) {
    const gameId = this.generateGameId(gamePath);
    if (this.metadata[gameId]) {
      delete this.metadata[gameId];
      this.saveMetadata();
      return { ok: true };
    }
    return { ok: false, error: 'Metadados não encontrados' };
  }

    /**
     * Busca capa da Steam usando appid
     */
    async fetchSteamCover(appid) {
      return new Promise((resolve) => {
        const url = `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/library_600x900.jpg`;
        
        const request = https.get(url, (res) => {
          if (res.statusCode === 200) {
            resolve({ ok: true, url });
          } else {
            resolve({ ok: false, error: 'Capa não encontrada' });
          }
        }).on('error', (err) => {
          resolve({ ok: false, error: err.message });
        });
        request.setTimeout(5000, () => request.destroy(new Error('Tempo de espera excedido')));
      });
    }

  /**
   * Baixa capa da Steam e salva localmente
   */
  async downloadSteamCover(appid, gamePath) {
    const gameId = this.generateGameId(gamePath);
    const coversDir = path.join(this.userDataPath, 'covers');
    
    try {
      if (!fs.existsSync(coversDir)) {
        fs.mkdirSync(coversDir, { recursive: true });
      }
    } catch (err) {
      console.warn('[MetadataManager] Não foi possível criar pasta de capas:', err.message);
      return { ok: false, error: err.message };
    }

    const coverPath = path.join(coversDir, `${gameId}.jpg`);
    const url = `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/library_600x900.jpg`;

    return new Promise((resolve) => {
      let file;
      
      try {
        file = fs.createWriteStream(coverPath);
        
        file.on('error', (err) => {
          console.warn('[MetadataManager] Erro ao escrever capa:', err.message);
          resolve({ ok: false, error: err.message });
        });

        https.get(url, (res) => {
          if (res.statusCode !== 200) {
            try { fs.unlinkSync(coverPath); } catch(e) {}
            resolve({ ok: false, error: 'Capa não encontrada' });
            return;
          }

          res.pipe(file);
          
          file.on('finish', () => {
            file.close();
            resolve({ ok: true, coverPath });
          });
        }).on('error', (err) => {
          try { fs.unlinkSync(coverPath); } catch(e) {}
          resolve({ ok: false, error: err.message });
        });

      } catch (err) {
        console.warn('[MetadataManager] Falha ao criar arquivo de capa:', err.message);
        resolve({ ok: false, error: err.message });
      }
    });
  }

  /**
   * Valida correspondência entre nome buscado e nome retornado
   */
  validateGameMatch(searchName, returnedName, minScore = 0.7) {
    const score = titleSimilarity(searchName, returnedName);
    console.log(`[MetadataManager] Validação: "${searchName}" vs "${returnedName}" → score: ${score.toFixed(2)}`);
    return score >= minScore;
  }

  /**
   * Atualiza metadados de jogo da Steam usando AppID (método seguro)
   */
  async updateSteamGameMetadata(gamePath, appid, originalName) {
    if (!appid) {
      return { ok: false, error: 'AppID não fornecido' };
    }

    console.log(`[MetadataManager] Atualizando jogo da Steam AppID: ${appid} (${originalName})`);
    
    // Usa diretamente o AppID garantindo capa correta
    const categoriesRequest = (async () => {
      try {
        const response = await fetch('https://store.steampowered.com/api/appdetails?appids=' + encodeURIComponent(appid), {
          signal: AbortSignal.timeout(5000)
        });
        const data = await response.json();
        return (data[appid]?.data?.categories || []).map(category => category.description).filter(Boolean);
      } catch (_) { return []; }
    })();
    const [result, categories] = await Promise.all([
      this.downloadSteamCover(appid, gamePath), categoriesRequest
    ]);
    this.metadata = this.loadMetadata();
    const previous = this.getMetadata(gamePath) || {};
    
    const metadata = {
      appid,
      nome: originalName,
      capa: result.ok ? result.coverPath : previous.capa || null,
      origem: 'steam',
      tags: [...new Set([...(previous.tags || []), 'Steam', ...categories])],
      ultimaAtualizacao: Date.now()
    };

    return this.setMetadata(gamePath, metadata);
  }

  /**
   * Importa metadados de jogo da Steam
   */
  async importSteamGame(gamePath, appid, gameName) {
    return this.updateSteamGameMetadata(gamePath, appid, gameName);
  }

  /**
   * Copia capa personalizada para a pasta de covers
   */
  async copyCustomCover(gamePath, sourcePath) {
    const gameId = this.generateGameId(gamePath);
    const coversDir = path.join(this.userDataPath, 'covers');
    
    if (!fs.existsSync(coversDir)) {
      fs.mkdirSync(coversDir, { recursive: true });
    }

    const ext = path.extname(sourcePath);
    const coverPath = path.join(coversDir, `${gameId}${ext}`);

    try {
      fs.copyFileSync(sourcePath, coverPath);
      return { ok: true, coverPath };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Define capa personalizada (arquivo local ou URL)
   */
  async setCustomCover(gamePath, source) {
    // Se for URL, salva a URL diretamente
    if (source.startsWith('http://') || source.startsWith('https://')) {
      return this.setMetadata(gamePath, { capa: source });
    }

    // Se for arquivo local, copia para pasta de covers
    const result = await this.copyCustomCover(gamePath, source);
    if (result.ok) {
      return this.setMetadata(gamePath, { capa: result.coverPath });
    }

    return result;
  }

  /**
   * Atualiza nome do jogo
   */
  updateGameName(gamePath, newName) {
    if (!newName || !newName.trim()) {
      return { ok: false, error: 'Nome inválido' };
    }
    
    const trimmedName = newName.trim();
    
    console.log("Novo nome salvo:", trimmedName);
    
    // 1. Salvar displayName NA BIBLIOTECA PRINCIPAL (persistente)
    // ✅ Não altera arquivo no disco, não altera path
    const scanner = require('./scanner');
    const patchResult = scanner.patchLibraryItem(this.userDataPath, gamePath, {
      displayName: trimmedName
    });
    
    if (!patchResult.ok) {
      console.error('[MetadataManager] Erro ao salvar displayName na biblioteca:', patchResult.error);
    }
    
    // 2. Salvar também nos metadados para compatibilidade
    const metadataResult = this.setMetadata(gamePath, { nome: trimmedName });
    
    if (metadataResult.ok) {
      try {
        // 3. Atualizar nome também nos arquivos HTML principais
        const filesToUpdate = [
          path.join(__dirname, 'index.html'),
          path.join(__dirname, 'fullscreen.html')
        ];
        
        // Extrair nome antigo do caminho do jogo (o nome original que está nos arquivos html)
        const oldName = path.basename(gamePath, path.extname(gamePath));
        
        filesToUpdate.forEach(filePath => {
          if (fs.existsSync(filePath)) {
            let fileContent = fs.readFileSync(filePath, 'utf8');
            
            // Procurar e substituir todas as ocorrências do nome antigo pelo novo nome
            // Usa expressão regular para encontrar o nome exato
            const regex = new RegExp(`\\b${oldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
            fileContent = fileContent.replace(regex, trimmedName);
            
            fs.writeFileSync(filePath, fileContent, 'utf8');
            console.log(`✅ [MetadataManager] Nome atualizado no arquivo: ${filePath}`);
          }
        });
        
        return { ok: true, message: `Nome alterado com sucesso! Atualizado em displayName, metadados e arquivos HTML.` };
      } catch (err) {
        console.error('[MetadataManager] Erro ao atualizar arquivos HTML:', err);
        return { ok: true, message: 'Nome salvo nos metadados, mas houve erro ao atualizar arquivos HTML.' };
      }
    }
    
    return metadataResult;
  }

  /**
   * Atualiza categoria do jogo
   */
  updateGameCategory(gamePath, category) {
    return this.setMetadata(gamePath, { categoria: category || 'Sem categoria' });
  }

  /**
   * Adiciona tag ao jogo
   */
  addTag(gamePath, tag) {
    console.log("✅ [MetadataManager] Adicionando tag:", tag, "para jogo:", gamePath);

    // ✅ Validação de entrada
    if (!gamePath || typeof gamePath !== "string") {
      console.error("❌ [MetadataManager] gamePath inválido:", gamePath);
      return { ok: false, error: "gamePath inválido" };
    }

    if (!tag || typeof tag !== "string" || !tag.trim()) {
      console.error("❌ [MetadataManager] Tag inválida:", tag);
      return { ok: false, error: "Tag inválida" };
    }

    // ✅ Cria estrutura se não existir
    const gameId = this.generateGameId(gamePath);
    
    if (!this.metadata[gameId]) {
      console.log("ℹ️ [MetadataManager] Criando estrutura nova para o jogo");
      this.metadata[gameId] = {
        gameId,
        gamePath,
        appid: null,
        nome: gamePath,
        capa: null,
        categoria: 'Sem categoria',
        tags: [],
        origem: 'local',
        dataAdicionado: Date.now()
      };
    }

    // ✅ Garante que tags é um array
    if (!Array.isArray(this.metadata[gameId].tags)) {
      this.metadata[gameId].tags = [];
    }

    const normalizedTag = tag.trim().toLowerCase();

    // ✅ Evita duplicatas
    if (!this.metadata[gameId].tags.includes(normalizedTag)) {
      this.metadata[gameId].tags.push(normalizedTag);
      console.log("✅ [MetadataManager] Tag adicionada com sucesso:", normalizedTag);
    } else {
      console.log("ℹ️ [MetadataManager] Tag já existe:", normalizedTag);
    }

    // ✅ Salva imediatamente no JSON
    this.saveMetadata();
    
    return { ok: true };
  }

  /**
   * Remove tag do jogo
   */
  removeTag(gamePath, tag) {
    const metadata = this.getMetadata(gamePath);
    if (!metadata || !metadata.tags) {
      return { ok: false, error: 'Jogo não encontrado' };
    }

    const normalizedTag = tag.trim().toLowerCase();
    metadata.tags = metadata.tags.filter(t => t !== normalizedTag);
    return this.setMetadata(gamePath, { tags: metadata.tags });
  }

  /**
   * Busca jogos por categoria
   */
  getGamesByCategory(category) {
    return Object.values(this.metadata).filter(m => m.categoria === category);
  }

  /**
   * Busca jogos por tag
   */
  getGamesByTag(tag) {
    const normalizedTag = tag.trim().toLowerCase();
    return Object.values(this.metadata).filter(m => 
      m.tags && m.tags.includes(normalizedTag)
    );
  }

  /**
   * Obtém todas as categorias únicas
   */
  getAllCategories() {
    const categories = new Set();
    Object.values(this.metadata).forEach(m => {
      if (m.categoria) categories.add(m.categoria);
    });
    return Array.from(categories).sort();
  }

  /**
   * Obtém todas as tags únicas
   */
  getAllTags() {
    const tags = new Set();
    Object.values(this.metadata).forEach(m => {
      if (m.tags) m.tags.forEach(t => tags.add(t));
    });
    return Array.from(tags).sort();
  }
}

module.exports = MetadataManager;
