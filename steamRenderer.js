/**
 * steamRenderer.js — Funções auxiliares para renderizar jogos da Steam na biblioteca
 */

/**
 * Gera URL da capa do jogo da Steam
 * @param {string} appId - Steam App ID
 * @returns {string} URL da imagem
 */
function getSteamCoverUrl(appId) {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`;
}

/**
 * Verifica se um item é um jogo da Steam
 * @param {object} item - Item da biblioteca
 * @returns {boolean}
 */
function isSteamGame(item) {
  return item.type === 'steam' || (item.path && item.path.startsWith('steam://'));
}

/**
 * Extrai o App ID de um jogo da Steam
 * @param {object} item - Item da biblioteca
 * @returns {string|null}
 */
function getSteamAppId(item) {
  if (item.steamAppId) return item.steamAppId;
  
  // Extrai do path steam://run/APPID
  if (item.path && item.path.startsWith('steam://run/')) {
    return item.path.replace('steam://run/', '');
  }
  
  return null;
}

/**
 * Gera URL da capa para um item (Steam ou local)
 * @param {object} item - Item da biblioteca
 * @returns {string|null}
 */
function getCoverUrl(item) {
  // Se for jogo da Steam, usa a API da Steam
  if (isSteamGame(item)) {
    const appId = getSteamAppId(item);
    if (appId) return getSteamCoverUrl(appId);
  }
  
  // Caso contrário, usa a capa local
  return item.localCoverPath || null;
}

// Exporta para uso global
if (typeof window !== 'undefined') {
  window.SteamRenderer = {
    getSteamCoverUrl,
    isSteamGame,
    getSteamAppId,
    getCoverUrl,
  };
}
