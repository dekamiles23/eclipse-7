/**
 * Estado persistente único (sagile-app-data.json): emuladores, biblioteca e espelho do localStorage.
 * Emuladores: gravação imediata (saveNow) para não perder dados ao fechar rápido ou em race com debounce.
 */

const fs = require("fs");
const path = require("path");

const FILENAME = "sagile-app-data.json";

/** @typedef {{ version: number, emulators: unknown[], library: { items: unknown[] }, rendererStorage: Record<string, string> }} AppStateFile */

function defaultState() {
  return {
    version: 3,
    emulators: [],
    library: { items: [] },
    rendererStorage: {},
    gameData: {},
  };
}

/**
 * Caminho raiz estável para leitura/escrita (evita duplicar cache em memória no Windows).
 * @param {string} userDataPath
 */
function resolveUserDataRoot(userDataPath) {
  if (!userDataPath || typeof userDataPath !== "string") return "";
  return path.normalize(userDataPath);
}

/**
 * Chave única para o Map em memória (Windows: mesma pasta com casing diferente).
 * @param {string} userDataPath
 */
function memoryCacheKey(userDataPath) {
  const n = resolveUserDataRoot(userDataPath);
  return process.platform === "win32" ? n.toLowerCase() : n;
}

/**
 * @param {any} parsed
 * @returns {AppStateFile}
 */
function normalizeState(parsed) {
  const s = defaultState();
  if (!parsed || typeof parsed !== "object") return s;
  s.emulators = Array.isArray(parsed.emulators) ? parsed.emulators : [];
  s.library = {
    items: Array.isArray(parsed.library?.items) ? parsed.library.items : [],
  };
  s.rendererStorage =
    parsed.rendererStorage && typeof parsed.rendererStorage === "object" && !Array.isArray(parsed.rendererStorage)
      ? { ...parsed.rendererStorage }
      : {};
  s.gameData =
    parsed.gameData && typeof parsed.gameData === "object" && !Array.isArray(parsed.gameData)
      ? { ...parsed.gameData }
      : {};
  return s;
}

/**
 * Renomeia arquivo corrompido para backup e evita sobrescrever dados recuperáveis sem tentativa.
 * @param {string} filePath
 */
function quarantineCorruptFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const bak = `${filePath}.corrupt.${Date.now()}.bak`;
    fs.renameSync(filePath, bak);
    console.warn("[appState] JSON inválido movido para:", bak);
  } catch (e) {
    console.warn("[appState] Não foi possível arquivar JSON corrompido:", e.message);
  }
}

/**
 * @param {string} userDataRoot — path normalizado do userData
 * @returns {AppStateFile}
 */
function loadOrMigrate(userDataRoot) {
  const unifiedPath = path.join(userDataRoot, FILENAME);

  if (fs.existsSync(unifiedPath)) {
    try {
      const raw = fs.readFileSync(unifiedPath, "utf8");
      if (!raw || !raw.trim()) {
        throw new Error("Arquivo vazio");
      }
      const parsed = JSON.parse(raw);
      return normalizeState(parsed);
    } catch (err) {
      console.warn("[appState] Falha ao ler JSON unificado:", err.message);
      quarantineCorruptFile(unifiedPath);
      // Continua para reconstruir a partir de legados / estado vazio (sem apagar backup)
    }
  }

  const state = defaultState();
  const legacyEmu = path.join(userDataRoot, "emulators.json");
  if (fs.existsSync(legacyEmu)) {
    try {
      const data = JSON.parse(fs.readFileSync(legacyEmu, "utf8"));
      if (Array.isArray(data.emulators)) state.emulators = data.emulators;
    } catch (err) {
      console.warn("[appState] Migração emulators.json:", err.message);
    }
  }
  const legacyLib = path.join(userDataRoot, "library.json");
  if (fs.existsSync(legacyLib)) {
    try {
      const data = JSON.parse(fs.readFileSync(legacyLib, "utf8"));
      if (Array.isArray(data.items)) state.library.items = data.items;
    } catch (err) {
      console.warn("[appState] Migração library.json:", err.message);
    }
  }

  try {
    writeToDisk(userDataRoot, state);
  } catch (e) {
    console.error("[appState] Falha ao gravar estado inicial:", e.message);
  }
  return state;
}

/** @type {Map<string, AppStateFile>} */
const mem = new Map();

/**
 * @param {string} userDataPath
 * @returns {AppStateFile}
 */
function ensureLoaded(userDataPath) {
  const key = memoryCacheKey(userDataPath);
  const root = resolveUserDataRoot(userDataPath);
  if (!mem.has(key)) {
    mem.set(key, loadOrMigrate(root));
  }
  return mem.get(key);
}

/**
 * Escrita atômica: arquivo temporário + rename, reduz risco de JSON truncado.
 * @param {string} userDataRoot
 * @param {AppStateFile} state
 */
function writeToDisk(userDataRoot, state) {
  const fp = path.join(userDataRoot, FILENAME);
  const dir = path.dirname(fp);
  fs.mkdirSync(dir, { recursive: true });

  const json = JSON.stringify(state, null, 2);
  const tmp = path.join(userDataRoot, `.${FILENAME}.tmp`);

  try {
    fs.writeFileSync(tmp, json, "utf8");
    try {
      fs.renameSync(tmp, fp);
    } catch (renameErr) {
      // Windows: destino pode existir
      try {
        fs.unlinkSync(fp);
      } catch (_) {}
      fs.renameSync(tmp, fp);
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch (_) {}
    throw err;
  }
}

/** @type {Map<string, ReturnType<typeof setTimeout>>} */
const debouncers = new Map();

function debouncerKey(userDataPath) {
  return memoryCacheKey(userDataPath);
}

/**
 * @param {string} userDataPath
 * @param {number} [delay=200]
 */
function scheduleSave(userDataPath, delay = 200) {
  const dk = debouncerKey(userDataPath);
  const root = resolveUserDataRoot(userDataPath);
  const prev = debouncers.get(dk);
  if (prev) clearTimeout(prev);
  const t = setTimeout(() => {
    debouncers.delete(dk);
    try {
      const st = ensureLoaded(userDataPath);
      writeToDisk(root, st);
      console.log("[appState] Estado salvo em", path.join(root, FILENAME));
    } catch (err) {
      console.error("[appState] Erro ao salvar (debounced):", err.message);
    }
  }, delay);
  debouncers.set(dk, t);
}

/**
 * @param {string} userDataPath
 */
function saveNow(userDataPath) {
  const dk = debouncerKey(userDataPath);
  const root = resolveUserDataRoot(userDataPath);
  const prev = debouncers.get(dk);
  if (prev) clearTimeout(prev);
  debouncers.delete(dk);
  try {
    const st = ensureLoaded(userDataPath);
    writeToDisk(root, st);
  } catch (err) {
    console.error("[appState] Erro ao salvar imediato:", err.message);
    throw err;
  }
}

/**
 * @param {string} userDataPath
 * @param {Record<string, string>} map
 */
function setRendererStorageFull(userDataPath, map) {
  const st = ensureLoaded(userDataPath);
  st.rendererStorage = map && typeof map === "object" && !Array.isArray(map) ? { ...map } : {};
  scheduleSave(userDataPath);
}

/**
 * Atualiza emuladores em memória e persiste na hora (evita perda ao reinício rápido).
 * @param {string} userDataPath
 * @param {unknown[]} emulators
 */
function setEmulators(userDataPath, emulators) {
  const st = ensureLoaded(userDataPath);
  st.emulators = Array.isArray(emulators) ? emulators : [];
  saveNow(userDataPath);
}

/**
 * @param {string} userDataPath
 * @param {unknown[]} items
 */
function setLibraryItems(userDataPath, items) {
  const st = ensureLoaded(userDataPath);
  st.library = { items: Array.isArray(items) ? items : [] };
  scheduleSave(userDataPath);
}

/**
 * @param {string} userDataPath
 */
function getPayloadForSync(userDataPath) {
  const st = ensureLoaded(userDataPath);
  return {
    emulators: st.emulators,
    library: st.library,
    rendererStorage: st.rendererStorage || {},
  };
}

module.exports = {
  FILENAME,
  ensureLoaded,
  getPayloadForSync,
  setRendererStorageFull,
  setEmulators,
  setLibraryItems,
  scheduleSave,
  saveNow,
  writeToDisk,
};
