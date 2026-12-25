const RPC = require("discord-rpc");

// ==============================================
// ✅ DISCORD RICH PRESENCE - FULLY FIXED & STABLE
// ==============================================
// Eclipse-7 Launcher - Production Ready
// Fixes: game name not showing, presence not updating, race conditions
// ==============================================

const CLIENT_ID = "1497296661607616666";

let rpcInstance = null;
let isReady = false;
let pendingActivity = null;
let lastActivity = null;
const launcherStartTime = Date.now();
let reconnectTimer = null;
const RECONNECT_DELAY = 12000;

// ==============================================
// DEFAULT LAUNCHER ACTIVITY
// ==============================================
const LAUNCHER_ACTIVITY = {
  details: "No Menu Principal",
  state: "Navegando pela biblioteca",
  startTimestamp: launcherStartTime,
  largeImageKey: "logo",
  largeImageText: "Eclipse-7 Launcher",
  smallImageKey: "logo",
  smallImageText: "Eclipse-7",
  instance: false,
  buttons: [
    {
      label: "Download Launcher",
      url: "https://dekamiles23.github.io/Sagile-Studios/games.html"
    }
  ]
};

// ==============================================
// INITIALIZATION
// ==============================================
function initRPC() {
  if (rpcInstance) return;

  console.log("🔍 [Discord RPC] Initializing...");

  try {
    RPC.register(CLIENT_ID);
    rpcInstance = new RPC.Client({ transport: "ipc" });

    // ==============================================
    // RPC READY EVENT - ONLY HERE WE CAN SEND ACTIVITY
    // ==============================================
    rpcInstance.on("ready", () => {
      isReady = true;
      console.log("✅ [Discord RPC] CONNECTED SUCCESSFULLY!");

      if (reconnectTimer) {
        clearInterval(reconnectTimer);
        reconnectTimer = null;
      }

      // Apply pending activity that was sent before we were ready
      if (pendingActivity) {
        // ✅ CORREÇÃO: SE TEM ATIVIDADE PENDENTE, UTILIZA ELA. NÃO SOBREESCREVE!
        setActivityInternal(pendingActivity);
        lastActivity = pendingActivity;
        pendingActivity = null;
      } else if (!lastActivity) {
        setActivityInternal(LAUNCHER_ACTIVITY);
      }
    });

    rpcInstance.on("disconnected", () => {
      isReady = false;
      console.log("⚠️ [Discord RPC] Disconnected. Will reconnect...");
      scheduleReconnect();
    });

    rpcInstance.on("error", (err) => {
      console.warn(`⚠️ [Discord RPC] Error: ${err.message}`);
    });

    // Start connection
    rpcInstance.login({ clientId: CLIENT_ID }).catch((err) => {
      console.warn(`⚠️ [Discord RPC] Login failed: ${err.message}`);
      scheduleReconnect();
    });

  } catch (err) {
    console.warn(`⚠️ [Discord RPC] Init failed: ${err.message}`);
    scheduleReconnect();
  }
}

// ==============================================
// AUTOMATIC RECONNECTION
// ==============================================
function scheduleReconnect() {
  if (reconnectTimer) return;

  reconnectTimer = setInterval(() => {
    console.log("🔄 [Discord RPC] Reconnect attempt...");
    rpcInstance = null;
    isReady = false;
    initRPC();
  }, RECONNECT_DELAY);
}


// ==============================================
// INTERNAL ACTIVITY SETTER (ONLY CALL WHEN READY)
// ==============================================
function setActivityInternal(activity) {
  if (!isReady || !rpcInstance) return false;

  try {
    rpcInstance.setActivity(activity)
      .then(() => {
        lastActivity = activity;
        console.log(`✅ [Discord RPC] Presence updated: ${activity.state || activity.details}`);
      })
      .catch((err) => {
        console.debug(`[Discord RPC] setActivity failed: ${err.message}`);
      });

    return true;
  } catch (e) {
    return false;
  }
}

// ==============================================
// PUBLIC API FUNCTIONS
// ==============================================

/**
 * Set any activity - safe to call ANY TIME, even before connected
 */
function setActivity(activity) {
  if (!activity) return;

  if (!isReady) {
    console.log("⏳ [Discord RPC] Activity stored pending connection");
    pendingActivity = activity;
    return;
  }

  console.log(`📢 [discordRPC] VAI ATUALIZAR PARA: ${activity.details} | ${activity.state}`);
  setActivityInternal(activity);
}

/**
 * Set launcher default presence
 */
function setLauncherPresence() {
  console.log("📺 Voltando para launcher");
  lastActivity = LAUNCHER_ACTIVITY;
  pendingActivity = null;
  setActivity(LAUNCHER_ACTIVITY);
}

/**
 * @param {string} gameName - Exact name of game to display
 * @param {string} cleanGameName - Cleaned name for asset key
 */

// Mapa de jogos para assets
const assetsMap = {
  "fnaf": "fnaf",
  "five nights at freddy's": "fnaf",
  "gtav": "gtav",
  "gta v": "gtav",
  "grand theft auto v": "gtav",
  "hl2": "hl2",
  "half-life 2": "hl2",
  "nier": "nier",
  "nier automata": "nier",
  "re5": "re5",
  "resident evil 5": "re5",
  "default": "logo" // fallback genérico
};

function setGamePresence(gameName) {
  if (!gameName || typeof gameName !== "string") {
    setLauncherPresence();
    return;
  }

  const cleanGameName = gameName.trim().toLowerCase();

  // Busca asset correspondente ou usa logo padrão
  const assetKey = assetsMap[cleanGameName] || assetsMap["default"];

  console.log("🎮 SETANDO JOGO:", cleanGameName);

  const activity = {
    details: gameName,                // Nome do jogo em destaque
    state: "Jogando via Eclipse-7",   // Texto secundário
    startTimestamp: Date.now(),
    largeImageKey: assetKey,          // asset configurado no portal
    largeImageText: gameName,
    smallImageKey: "logo",            // ícone padrão do launcher
    smallImageText: "In game",
    instance: false,
    buttons: [
      { label: "Download Launcher", url: "https://seusite.com" }
    ]
  };

  setActivity(activity);
}

/**
 * Clear presence completely
 */
function clearPresence() {
  if (!isReady || !rpcInstance) return;

  try {
    rpcInstance.clearActivity().catch(() => {});
    lastActivity = null;
    console.log("❌ [Discord RPC] Presence cleared");
  } catch (e) {}
}

// AUTO INITIALIZE WHEN MODULE LOADS
initRPC();

// EXPORT PUBLIC API
module.exports = {
  initRPC,
  setLauncherPresence,
  setGamePresence,
  clearPresence
};