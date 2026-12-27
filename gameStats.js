/**
 * Sistema de estatísticas e categorização de jogos
 * Gerencia tempo jogado, tags, datas e filtros
 */

const appState = require('./appState');

/**
 * Estrutura de dados de um jogo:
 * {
 *   gameId: string,
 *   nome: string,
 *   caminhoExe: string,
 *   tags: string[],
 *   dataAdicionado: number (timestamp),
 *   tempoJogado: number (minutos),
 *   pid: number | null (processo ativo)
 * }
 */

/** @type {Map<string, { startTime: number, pid: number }>} */
const activeGames = new Map();

function sessionKey(userDataPath, gameId) {
  const root = require('path').resolve(userDataPath);
  return JSON.stringify([process.platform === 'win32' ? root.toLowerCase() : root, gameId]);
}

/**
 * Gera ID único para o jogo baseado no caminho
 * @param {string} path
 */
function generateGameId(path) {
  return Buffer.from(path.toLowerCase()).toString('base64').replace(/[^a-zA-Z0-9]/g, '');
}

/**
 * Carrega dados de estatísticas
 * @param {string} userDataPath
 */
function loadGameStats(userDataPath) {
  const state = appState.ensureLoaded(userDataPath);
  return state.gameStats || {};
}

/**
 * Salva dados de estatísticas
 * @param {string} userDataPath
 * @param {object} stats
 */
function saveGameStats(userDataPath, stats) {
  const state = appState.ensureLoaded(userDataPath);
  state.gameStats = stats;
  appState.scheduleSave(userDataPath);
}

/**
 * Adiciona ou atualiza jogo nas estatísticas
 * @param {string} userDataPath
 * @param {object} gameData
 */
function addOrUpdateGame(userDataPath, gameData) {
  const stats = loadGameStats(userDataPath);
  const gameId = gameData.gameId || generateGameId(gameData.caminhoExe);
  
  if (!stats[gameId]) {
    stats[gameId] = {
      gameId,
      nome: gameData.nome || gameData.caminhoExe.split(/[\\/]/).pop(),
      caminhoExe: gameData.caminhoExe,
      tags: gameData.tags || [],
      dataAdicionado: Date.now(),
      tempoJogado: 0,
      pid: null
    };
  } else {
    // Atualiza apenas campos fornecidos
    if (gameData.nome) stats[gameId].nome = gameData.nome;
    if (gameData.tags) stats[gameId].tags = gameData.tags;
  }
  
  saveGameStats(userDataPath, stats);
  return stats[gameId];
}

/**
 * Inicia contagem de tempo para um jogo
 * @param {string} userDataPath
 * @param {string} gameId
 * @param {number} pid
 */
function startPlaytime(userDataPath, gameId, pid) {
  const key = sessionKey(userDataPath, gameId);
  if (activeGames.has(key)) {
    console.warn(`[gameStats] Jogo ${gameId} já está em execução`);
    return;
  }
  
  activeGames.set(key, {
    gameId,
    userDataPath,
    startTime: Date.now(),
    pid,
    isSteam: pid === -1
  });
  
  console.log(`[gameStats] Iniciado contador para ${gameId} (PID: ${pid}, Steam: ${pid === -1})`);
}

/**
 * Para contagem de tempo e salva
 * @param {string} userDataPath
 * @param {string} gameId
 */
function stopPlaytime(userDataPath, gameId) {
  const key = sessionKey(userDataPath, gameId);
  const active = activeGames.get(key);
  if (!active) {
    console.warn(`[gameStats] Jogo ${gameId} não estava em execução`);
    return 0;
  }
  
  const elapsed = Math.max(0, Date.now() - active.startTime) / 60000; // minutos, incluindo frações
  activeGames.delete(key);
  
  const stats = loadGameStats(userDataPath);
  if (stats[gameId]) {
    stats[gameId].tempoJogado = (stats[gameId].tempoJogado || 0) + elapsed;
    stats[gameId].pid = null;
    saveGameStats(userDataPath, stats);
    console.log(`[gameStats] Jogo ${gameId} jogado por ${elapsed} minutos (total: ${stats[gameId].tempoJogado})`);
  }
  
  return elapsed;
}

/**
 * Adiciona tag a um jogo
 * @param {string} userDataPath
 * @param {string} gameId
 * @param {string} tag
 */
function addTag(userDataPath, gameId, tag) {
  const stats = loadGameStats(userDataPath);
  if (!stats[gameId]) return false;
  
  if (!stats[gameId].tags) stats[gameId].tags = [];
  if (!stats[gameId].tags.includes(tag)) {
    stats[gameId].tags.push(tag);
    saveGameStats(userDataPath, stats);
  }
  return true;
}

/**
 * Remove tag de um jogo
 * @param {string} userDataPath
 * @param {string} gameId
 * @param {string} tag
 */
function removeTag(userDataPath, gameId, tag) {
  const stats = loadGameStats(userDataPath);
  if (!stats[gameId] || !stats[gameId].tags) return false;
  
  stats[gameId].tags = stats[gameId].tags.filter(t => t !== tag);
  saveGameStats(userDataPath, stats);
  return true;
}

/**
 * Filtra jogos recentes (ordenados por data de adição)
 * @param {string} userDataPath
 */
function getRecent(userDataPath) {
  const stats = loadGameStats(userDataPath);
  return Object.values(stats)
    .sort((a, b) => (b.dataAdicionado || 0) - (a.dataAdicionado || 0));
}

/**
 * Filtra jogos mais jogados (ordenados por tempo)
 * @param {string} userDataPath
 */
function getMostPlayed(userDataPath) {
  const stats = loadGameStats(userDataPath);
  return Object.values(stats)
    .filter(g => (g.tempoJogado || 0) > 0)
    .sort((a, b) => (b.tempoJogado || 0) - (a.tempoJogado || 0));
}

/**
 * Filtra jogos multiplayer
 * @param {string} userDataPath
 */
function getMultiplayer(userDataPath) {
  const stats = loadGameStats(userDataPath);
  return Object.values(stats)
    .filter(g => g.tags && g.tags.includes('multiplayer'));
}

/**
 * Obtém jogo mais jogado
 * @param {string} userDataPath
 */
function getTopGame(userDataPath) {
  const mostPlayed = getMostPlayed(userDataPath);
  return mostPlayed.length > 0 ? mostPlayed[0] : null;
}

/**
 * Formata tempo em horas e minutos
 * @param {number} minutes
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
 * Monitora processos ativos e para contador quando fecham
 * @param {string} userDataPath
 */
function monitorActiveProcesses(userDataPath) {
  const { exec } = require('child_process');
  
  setInterval(() => {
    for (const data of activeGames.values()) {
      
      // Jogos Steam: sempre contam enquanto existirem no Map
      // (não temos PID, então o usuário vai ter que fechar manualmente ou o sistema vai detectar quando o Steam fechar)
      if (data.isSteam) {
        // Para Steam nós contamos o tempo automaticamente enquanto estiver ativo
        // Podemos adicionar verificação do processo steam.exe futuramente
        continue;
      }
      
      if (!data.pid || data.pid === -1) continue;
      
      // Verifica se processo ainda existe
      const cmd = process.platform === 'win32' 
        ? `tasklist /FI "PID eq ${data.pid}" /NH`
        : `ps -p ${data.pid}`;
      
      exec(cmd, (err, stdout) => {
        if (err || !stdout || stdout.includes('INFO: No tasks')) {
          console.log(`[gameStats] Processo ${data.pid} encerrado, parando contador`);
          stopPlaytime(data.userDataPath, data.gameId);
        }
      });
    }
  }, 5000); // Verifica a cada 5 segundos
}

/**
 * Obtém estatísticas gerais
 * @param {string} userDataPath
 */
function getStats(userDataPath) {
  const stats = loadGameStats(userDataPath);
  const games = Object.values(stats);
  const topGame = getTopGame(userDataPath);
  
  return {
    totalGames: games.length,
    totalPlaytime: games.reduce((sum, g) => sum + (g.tempoJogado || 0), 0),
    mostPlayedGame: topGame ? {
      nome: topGame.nome,
      tempo: formatPlaytime(topGame.tempoJogado)
    } : null,
    multiplayerCount: games.filter(g => g.tags && g.tags.includes('multiplayer')).length
  };
}

module.exports = {
  generateGameId,
  addOrUpdateGame,
  startPlaytime,
  stopPlaytime,
  addTag,
  removeTag,
  getRecent,
  getMostPlayed,
  getMultiplayer,
  getTopGame,
  formatPlaytime,
  monitorActiveProcesses,
  getStats,
  loadGameStats
};
