/**
 * Varredura de pastas (ROM / .exe) e biblioteca persistida via appState.
 * Itens podem incluir: serial (PS2), localCoverPath, displayName, hidden.
 */

const fs = require("fs");
const path = require("path");
const appState = require("./appState");
const ps2CoversService = require("./ps2CoversService");
const { normalizeSteamUri: steamUri } = require("./steamUri");
const { isLinuxExecutableExtension, isLinuxExecutableFile } = require("./platformSupport");

/** Extensões alvo (minúsculas, com ponto) */
const TARGET_EXTENSIONS = new Set([".iso", ".cue", ".bin", ".img", ".chd", ".exe", ".steam"]);

const ROM_EXTENSIONS = new Set([".iso", ".cue", ".bin", ".img", ".chd"]);

/**
 * Chave estável para deduplicação (Windows: case-insensitive).
 * @param {string} filePath
 */
function libraryKey(filePath) {
  const uri = steamUri(filePath);
  if (uri) return uri;
  const n = path.normalize(filePath);
  return process.platform === "win32" ? n.toLowerCase() : n;
}

/**
 * Normaliza um item da biblioteca para persistência.
 * @param {any} it
 */
function normalizeLibraryItem(it) {
  if (!it || typeof it.path !== "string") return null;
  const normalized = steamUri(it.path) || path.normalize(it.path);
  const extRaw = typeof it.extension === "string" ? it.extension : path.extname(normalized);
  const extLow = extRaw.toLowerCase();
  const extension = extLow ? (extLow.startsWith(".") ? extLow : `.${extLow}`) : "";
  const linuxExecutable = process.platform === "linux" && isLinuxExecutableExtension(extension);
  const inferredType = extension === ".exe" || linuxExecutable
    ? "exe"
    : extension === ".steam" ? "steam" : "rom";
  const type = it.type === "exe" || it.type === "rom" || it.type === "steam" ? it.type : inferredType;
  /** @type {Record<string, unknown>} */
  const out = { path: normalized, type, extension };
  if (Number.isFinite(it.addedAt) && it.addedAt > 0) out.addedAt = it.addedAt;
  for (const field of ["category", "platform", "genre"]) {
    if (typeof it[field] === "string" && it[field]) out[field] = it[field];
  }
  if (Array.isArray(it.tags)) out.tags = it.tags.filter(tag => typeof tag === "string");
  if (type === "steam" && it.steamAppId != null) out.steamAppId = String(it.steamAppId);
  if (it.serial != null && String(it.serial).trim()) {
    out.serial = String(it.serial).trim().toUpperCase().replace(/_/g, "-").replace(/\s+/g, "");
  }
  if (it.localCoverPath != null && String(it.localCoverPath).trim()) {
    try {
      out.localCoverPath = path.normalize(String(it.localCoverPath).trim());
    } catch (_) {}
  }
  if (it.displayName != null && String(it.displayName).trim()) {
    out.displayName = String(it.displayName).trim();
  }
  if (it.hidden === true) out.hidden = true;
  return /** @type {any} */ (out);
}

/**
 * @typedef {{
 *   path: string,
 *   type: 'rom' | 'exe',
 *   extension: string,
 *   serial?: string,
 *   localCoverPath?: string,
 *   displayName?: string,
 *   hidden?: boolean
 * }} LibraryItem
 */

/**
 * @param {string} userDataPath
 * @returns {{ version: number, items: LibraryItem[] }}
 */
function loadLibrary(userDataPath) {
  const st = appState.ensureLoaded(userDataPath);
  const items = Array.isArray(st.library?.items) ? st.library.items : [];
  const cleaned = [];
  const seen = new Set();
  for (const it of items) {
    const norm = normalizeLibraryItem(it);
    if (!norm) continue;
    const key = libraryKey(norm.path);
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(norm);
  }
  return { version: 1, items: cleaned };
}

/**
 * @param {string} userDataPath
 * @param {LibraryItem[]} items
 */
function saveLibrary(userDataPath, items) {
  const previous = new Map(appState.ensureLoaded(userDataPath).library.items
    .filter(item => typeof item?.path === "string")
    .map(item => [libraryKey(item.path), item.addedAt]));
  const seen = new Set();
  const deduped = [];
  for (const it of items) {
    const norm = normalizeLibraryItem(it);
    if (!norm) continue;
    const key = libraryKey(norm.path);
    if (!norm.addedAt) norm.addedAt = previous.has(key) ? (previous.get(key) || 0) : Date.now();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(norm);
  }
  appState.setLibraryItems(userDataPath, deduped);
  appState.saveNow(userDataPath);
}

function removeLibraryItem(userDataPath, itemPath) {
  if (typeof itemPath !== "string" || !itemPath) return { ok: false, error: "Caminho inválido." };
  const state = appState.ensureLoaded(userDataPath);
  const key = libraryKey(itemPath);
  const index = state.library.items.findIndex(item =>
    typeof item?.path === "string" && libraryKey(item.path) === key
  );
  if (index < 0) return { ok: false, error: "Jogo não encontrado na biblioteca." };
  state.library.items.splice(index, 1);
  appState.saveNow(userDataPath);
  return { ok: true };
}

/**
 * Conjunto de extensões declaradas pelos emuladores (minúsculas, com ponto).
 * @param {unknown[]} emulators
 * @returns {Set<string>}
 */
function supportedExtensionsFromEmulators(emulators) {
  const out = new Set();
  for (const em of emulators || []) {
    const list = em && typeof em === "object" && Array.isArray(em.supportedExtensions) ? em.supportedExtensions : [];
    for (const raw of list) {
      if (typeof raw !== "string") continue;
      let e = raw.trim().toLowerCase();
      if (!e) continue;
      if (!e.startsWith(".")) e = `.${e}`;
      out.add(e);
    }
  }
  return out;
}

/**
 * Extensão do item da biblioteca (a partir de `extension` ou do path).
 * @param {any} it
 */
function libraryItemExtension(it) {
  let e = String((it && it.extension) || "").toLowerCase();
  if (e && !e.startsWith(".")) e = `.${e}`;
  if (!e && it && typeof it.path === "string") {
    e = path.extname(it.path).toLowerCase();
    if (e && !e.startsWith(".")) e = `.${e}`;
  }
  return e || "";
}

/**
 * Remove da biblioteca persistida (somente JSON) ROMs que nenhum emulador restante declara suportar.
 * Executáveis (.exe) permanecem. Não apaga pastas nem ISOs no disco.
 * @param {string} userDataPath
 * @param {unknown[]} emulators — lista já a ser salva (pós-remoção)
 * @returns {{ removed: number, remaining: number }}
 */
function pruneLibraryToEmulatorSupport(userDataPath, emulators) {
  const supported = supportedExtensionsFromEmulators(emulators);
  const lib = loadLibrary(userDataPath);
  const before = lib.items.length;
  const items = lib.items.filter((it) => {
    if (!it) return false;
    if (it.type === "exe" || it.type === "steam") return true;
    const e = libraryItemExtension(it);
    if (e === ".exe") return true;
    if (it.type === "rom") {
      if (!e) return false;
      return supported.has(e);
    }
    return supported.has(e) || it.type !== "rom";
  });
  saveLibrary(userDataPath, items);
  appState.saveNow(userDataPath);
  return { removed: before - items.length, remaining: items.length };
}

/**
 * @param {string} userDataPath
 * @param {string} itemPath
 * @param {Record<string, unknown>} patch
 */
function patchLibraryItem(userDataPath, itemPath, patch) {
  const lib = loadLibrary(userDataPath);
  const key = libraryKey(itemPath);
  let found = false;
  const items = lib.items.map((it) => {
    if (libraryKey(it.path) !== key) return it;
    found = true;
    const merged = { ...it, ...patch };
    if (patch.hidden === false) delete merged.hidden;
    const n = normalizeLibraryItem(merged);
    return n || it;
  });
  if (!found) {
    // Item não existe ainda — insere diretamente
    const extRaw = path.extname(itemPath).toLowerCase();
    const ext = extRaw ? (extRaw.startsWith('.') ? extRaw : `.${extRaw}`) : '';
    const type = patch.type || (ext === '.exe' || (process.platform === 'linux' && isLinuxExecutableExtension(ext)) ? 'exe' : 'rom');
    const newItem = normalizeLibraryItem({ path: itemPath, type, extension: ext, ...patch });
    if (!newItem) return { ok: false, error: "Dados inválidos para inserção." };
    if (newItem.hidden === false) delete newItem.hidden;
    items.push(newItem);
  }
  saveLibrary(userDataPath, items);
  return { ok: true };
}

/**
 * Renomeia o arquivo ISO/ROM no disco e atualiza o path na biblioteca.
 * @param {string} userDataPath
 * @param {string} itemPath
 * @param {string} newFilenameWithExt — apenas nome do arquivo (sem pastas)
 */
function renameLibraryFile(userDataPath, itemPath, newFilenameWithExt) {
  const bn = path.basename(newFilenameWithExt);
  if (bn !== newFilenameWithExt || bn.includes("..") || bn.includes("/") || bn.includes("\\")) {
    return { ok: false, error: "Nome de arquivo inválido." };
  }
  const dir = path.dirname(itemPath);
  const newPath = path.join(dir, bn);
  if (libraryKey(newPath) === libraryKey(itemPath)) {
    return { ok: true, newPath: path.normalize(newPath) };
  }
  if (fs.existsSync(newPath)) {
    return { ok: false, error: "Já existe um arquivo com esse nome na pasta." };
  }
  fs.renameSync(itemPath, newPath);
  const normNew = path.normalize(newPath);
  const lib = loadLibrary(userDataPath);
  const items = lib.items.map((it) =>
    libraryKey(it.path) === libraryKey(itemPath) ? normalizeLibraryItem({ ...it, path: normNew }) : it
  );
  saveLibrary(userDataPath, items);
  return { ok: true, newPath: normNew };
}

/**
 * Classifica arquivo encontrado.
 * @param {string} ext — minúsculas, com ponto
 * @returns {{ type: 'rom' | 'exe', extension: string } | null}
 */
function classifyFile(ext, supported = new Set(), filePath = null, platform = process.platform) {
  if (platform === "linux" && (isLinuxExecutableExtension(ext) || (filePath && isLinuxExecutableFile(filePath, platform)))) {
    return { type: "exe", extension: ext };
  }
  if (!TARGET_EXTENSIONS.has(ext) && !supported.has(ext)) return null;
  if (ext === ".exe") return { type: "exe", extension: ".exe" };
  if (ext === ".steam") return { type: "steam", extension: ".steam" };
  if (ROM_EXTENSIONS.has(ext) || supported.has(ext)) return { type: "rom", extension: ext };
  return null;
}

/**
 * Escaneia apenas o nível raiz da pasta (sem subpastas).
 * @param {string} rootDir
 * @returns {LibraryItem[]}
 */
function scanFolderShallow(rootDir, supported = new Set()) {
  const normalizedRoot = path.normalize(rootDir);
  const found = [];
  let entries;
  try {
    entries = fs.readdirSync(normalizedRoot, { withFileTypes: true });
  } catch (err) {
    console.warn(`[scanner] Não foi possível ler: ${normalizedRoot} — ${err.message}`);
    return found;
  }
  for (const ent of entries) {
    if (!ent.isFile()) continue;
    const ext = path.extname(ent.name).toLowerCase();
    const fullPath = path.join(normalizedRoot, ent.name);
    const kind = classifyFile(ext, supported, fullPath);
    if (!kind) continue;
    found.push({ path: path.normalize(fullPath), type: kind.type, extension: kind.extension });
  }
  return found;
}

/**
 * Escaneia uma pasta recursivamente. Registra logs no console.
 * @param {string} rootDir
 * @returns {LibraryItem[]}
 */
function scanFolder(rootDir, supported = new Set()) {
  const normalizedRoot = path.normalize(rootDir);
  // Falhas na pasta escolhida precisam chegar à interface.
  fs.accessSync(normalizedRoot, fs.constants.R_OK);
  if (!fs.statSync(normalizedRoot).isDirectory()) throw new Error("A pasta selecionada é inválida.");
  console.log(`[scanner] Início do scan em: ${normalizedRoot}`);
  /** @type {LibraryItem[]} */
  const found = [];

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      console.warn(`[scanner] Não foi possível ler o diretório: ${dir} — ${err.message}`);
      return;
    }

    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        console.log(`[scanner] Entrando na pasta: ${full}`);
        walk(full);
        continue;
      }
      if (!ent.isFile()) continue;

      const ext = path.extname(ent.name).toLowerCase();
      const kind = classifyFile(ext, supported, full);
      if (!kind) continue;

      const item = {
        path: path.normalize(full),
        type: kind.type,
        extension: kind.extension,
      };
      console.log(`[scanner] Encontrado [${kind.type}]: ${item.path}`);
      found.push(item);
    }
  }

  walk(normalizedRoot);
  console.log(`[scanner] Scan concluído. Total de arquivos relevantes: ${found.length}`);
  return found;
}

/**
 * Mescla novos itens na biblioteca existente, ignorando duplicatas.
 */
function mergeWithoutDuplicates(existing, discovered) {
  const seen = new Set(existing.map((i) => libraryKey(i.path)));
  const merged = [...existing];
  for (const it of discovered) {
    const key = libraryKey(it.path);
    if (seen.has(key)) {
      console.log(`[scanner] Duplicata ignorada: ${it.path}`);
      continue;
    }
    seen.add(key);
    let norm = normalizeLibraryItem(it) || it;
    if (norm && norm.type === "rom") {
      const ext = (norm.extension || "").toLowerCase();
      if (ROM_EXTENSIONS.has(ext) && !norm.serial) {
        const g = ps2CoversService.guessSerialFromBasename(path.basename(norm.path));
        if (g) norm = normalizeLibraryItem({ ...norm, serial: g }) || norm;
      }
    }
    merged.push(norm);
  }
  return merged;
}

/**
 * Escaneia e persiste na biblioteca (JSON unificado).
 */
function scanAndMergeLibrary(userDataPath, folderPath) {
  const lib = loadLibrary(userDataPath);
  const state = appState.ensureLoaded(userDataPath);
  const supported = supportedExtensionsFromEmulators(state.emulators);
  const discovered = scanFolder(folderPath, supported);
  const foundKeys = new Set(discovered.map(item => libraryKey(item.path)));
  let restored = 0;
  for (const item of lib.items) {
    if (item.hidden && foundKeys.has(libraryKey(item.path))) {
      delete item.hidden;
      restored++;
    }
  }
  const before = lib.items.length;
  const merged = mergeWithoutDuplicates(lib.items, discovered);
  saveLibrary(userDataPath, merged);
  return { items: merged, added: merged.length - before, restored, discovered };
}

/**
 * Escaneia e persiste na biblioteca (JSON unificado) — apenas nível raiz.
 */
function scanAndMergeLibraryShallow(userDataPath, folderPath) {
  const lib = loadLibrary(userDataPath);
  const state = appState.ensureLoaded(userDataPath);
  const supported = supportedExtensionsFromEmulators(state.emulators);
  const discovered = scanFolderShallow(folderPath, supported);
  const foundKeys = new Set(discovered.map(item => libraryKey(item.path)));
  let restored = 0;
  for (const item of lib.items) {
    if (item.hidden && foundKeys.has(libraryKey(item.path))) {
      delete item.hidden;
      restored++;
    }
  }
  const before = lib.items.length;
  const merged = mergeWithoutDuplicates(lib.items, discovered);
  saveLibrary(userDataPath, merged);
  return { items: merged, added: merged.length - before, restored, discovered };
}

module.exports = {
  TARGET_EXTENSIONS,
  classifyFile,
  loadLibrary,
  saveLibrary,
  removeLibraryItem,
  scanFolder,
  scanFolderShallow,
  mergeWithoutDuplicates,
  scanAndMergeLibrary,
  scanAndMergeLibraryShallow,
  libraryKey,
  normalizeLibraryItem,
  patchLibraryItem,
  renameLibraryFile,
  pruneLibraryToEmulatorSupport,
  supportedExtensionsFromEmulators,
};
