/**
 * steamGridDBService.js — Busca de capas, banners e logos para jogos via API SteamGridDB
 * Implementado conforme requisitos: busca por nome, sem AppID Steam, filtros e priorização
 */

const https = require("https");

const STEAMGRIDDB_API_BASE = "https://www.steamgriddb.com/api/v2";
const USER_AGENT = "Eclipse7-Launcher/1.0";

// ===== FETCH JSON UTILITÁRIO =====
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const options = new URL(url);
    options.headers = { 
      "User-Agent": USER_AGENT,
      "Authorization": "Bearer 8c9ef8e3fa6b7930b85e6d90e15608f3"
    };
    
    https.get(options, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try { resolve(JSON.parse(data)); } 
        catch (e) { reject(e); }
      });
    }).on("error", reject);
  });
}

// ===== VARIAÇÕES DE NOME PARA BUSCA =====
function generateNameVariations(originalName) {
  const variations = [];
  const clean = originalName.trim();
  
  variations.push(clean);
  
  // Remover ano no final
  variations.push(clean.replace(/\s*\(\d{4}\)$/gi, ""));
  variations.push(clean.replace(/\s*\d{4}$/gi, ""));
  
  // Remover edições especiais
  variations.push(clean.replace(/\s*\[(.*?)\]$/gi, ""));
  variations.push(clean.replace(/\s*\((Gold|Premium|Deluxe|Definitive|Ultimate|Edition|Remaster|Remake|Game of the Year|GotY)\)$/gi, ""));
  
  // Remover subtítulos
  const noSubtitle = clean.split(/[:\-]/)[0].trim();
  if (noSubtitle.length > 3) variations.push(noSubtitle);
  
  // Limpar duplicações e strings vazias
  return [...new Set(variations)].filter(v => v.length > 2);
}

// ===== CALCULAR SIMILARIDADE DE NOME (FUZZY) =====
function calculateNameSimilarity(a, b) {
  const normalize = s => s.toLowerCase().replace(/[^a-z0-9]/g, "").trim();
  const str1 = normalize(a);
  const str2 = normalize(b);
  
  if (str1 === str2) return 1.0;
  if (str1.includes(str2) || str2.includes(str1)) return 0.8;
  
  let matches = 0;
  for (const c of str1) if (str2.includes(c)) matches++;
  
  return matches / Math.max(str1.length, str2.length);
}

// ===== BUSCAR GAME ID NO STEAMGRIDDB POR NOME =====
async function searchGameId(gameName) {
  const variations = generateNameVariations(gameName);
  
  for (const searchTerm of variations) {
    try {
      const url = `${STEAMGRIDDB_API_BASE}/search/autocomplete/${encodeURIComponent(searchTerm)}`;
      const response = await fetchJson(url);
      
      if (!response.success || !response.data || response.data.length === 0) continue;
      
      // Rankear resultados por similaridade e popularidade
      const scoredResults = response.data.map(game => ({
        ...game,
        score: calculateNameSimilarity(gameName, game.name) * 0.7 + (Math.min(game.popularity, 1000) / 1000) * 0.3
      })).sort((a, b) => b.score - a.score);
      
      // ✅ REMOVIDO LIMIAR DE SCORE - ACEITA SEMPRE O PRIMEIRO RESULTADO
      return scoredResults[0].id;
    } catch (_) {}
  }
  
  return null;
}

// ===== BUSCAR IMAGENS DE UM TIPO ESPECÍFICO =====
async function fetchImages(gameId, type) {
  try {
    const url = `${STEAMGRIDDB_API_BASE}/${type}/game/${gameId}?sort=score&dir=desc`;
    const response = await fetchJson(url);
    
    if (!response.success || !response.data) return [];
    
    // Filtrar e formatar resultados
    return response.data
      .sort((a, b) => b.score - a.score)
      .map(img => ({
        url: img.url,
        resolution: `${img.width}x${img.height}`,
        score: img.score
      }));
  } catch (_) {
    return [];
  }
}

// ===== FUNÇÃO PRINCIPAL =====
/**
 * Busca todas as imagens para um jogo utilizando apenas o nome
 * @param {string} gameName Nome do jogo para busca
 * @returns {Promise<Object>} JSON estruturado com grids, heroes e logos
 */
async function getSteamGridDBImages(gameName) {
  const result = {
    game: gameName,
    results: {
      grid: [],
      hero: [],
      logo: []
    }
  };
  
  try {
    // 1. Buscar ID do jogo no SteamGridDB
    const gameId = await searchGameId(gameName);
    if (!gameId) return result;
    
    // 2. Buscar todos os tipos de imagem em paralelo
    const [grids, heroes, logos] = await Promise.all([
      fetchImages(gameId, "grids"),
      fetchImages(gameId, "heroes"),
      fetchImages(gameId, "logos")
    ]);
    
    // 3. Priorizar resoluções padrão Steam
    result.results.grid = grids
      .sort((a, b) => {
        const aIsIdeal = a.resolution === "600x900" ? 1000 : 0;
        const bIsIdeal = b.resolution === "600x900" ? 1000 : 0;
        return (b.score + bIsIdeal) - (a.score + aIsIdeal);
      })
      .map(({url, resolution}) => ({url, resolution}));
    
    result.results.hero = heroes
      .sort((a, b) => {
        const aIsIdeal = a.resolution === "1920x620" ? 1000 : 0;
        const bIsIdeal = b.resolution === "1920x620" ? 1000 : 0;
        return (b.score + bIsIdeal) - (a.score + aIsIdeal);
      })
      .map(({url, resolution}) => ({url, resolution}));
    
    result.results.logo = logos
      .sort((a, b) => b.score - a.score)
      .map(({url, resolution}) => ({url, resolution}));
    
    return result;
  } catch (_) {
    return result;
  }
}

// ===== TESTE RÁPIDO (chame via linha de comando) =====
if (require.main === module) {
  const testGame = process.argv[2] || "Half-Life 2";
  console.log(`Buscando imagens para: ${testGame}`);
  
  getSteamGridDBImages(testGame)
    .then(result => {
      console.log(JSON.stringify(result, null, 2));
      console.log(`\nResultados encontrados:`);
      console.log(`✅ Grids: ${result.results.grid.length}`);
      console.log(`✅ Heroes: ${result.results.hero.length}`);
      console.log(`✅ Logos: ${result.results.logo.length}`);
    })
    .catch(err => console.error("Erro:", err));
}

module.exports = {
  getSteamGridDBImages,
  searchGameId,
  generateNameVariations,
  calculateNameSimilarity
};