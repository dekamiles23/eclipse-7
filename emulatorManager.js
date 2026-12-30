/**
 * Emuladores: normalização, leitura/escrita via appState (JSON unificado).
 * Várias entradas podem compartilhar a mesma extensão; use findEmulatorsForExtension.
 */

const path = require("path");
const crypto = require("crypto");
const appState = require("./appState");

/** @typedef {{ id: string, name: string, executablePath: string, supportedExtensions: string[] }} Emulator */

/**
 * Normaliza extensões para o formato ".iso" (minúsculas).
 * @param {string[]} extensions
 * @returns {string[]}
 */
function normalizeExtensionList(extensions) {
  if (!Array.isArray(extensions)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of extensions) {
    if (typeof raw !== "string") continue;
    let e = raw.trim().toLowerCase();
    if (!e) continue;
    if (!e.startsWith(".")) e = `.${e}`;
    if (seen.has(e)) continue;
    seen.add(e);
    out.push(e);
  }
  return out;
}

/**
 * @param {any} e
 * @returns {Emulator | null}
 */
function normalizeEmulatorEntry(e) {
  if (!e || typeof e.executablePath !== "string" || typeof e.name !== "string") return null;
  return {
    id: typeof e.id === "string" ? e.id : crypto.randomUUID(),
    name: String(e.name),
    executablePath: path.normalize(String(e.executablePath)),
    supportedExtensions: normalizeExtensionList(e.supportedExtensions || []),
  };
}

/**
 * @param {string} userDataPath
 * @returns {{ version: number, emulators: Emulator[] }}
 */
function loadEmulators(userDataPath) {
  const st = appState.ensureLoaded(userDataPath);
  const list = Array.isArray(st.emulators) ? st.emulators : [];
  const emulators = list.map(normalizeEmulatorEntry).filter(Boolean);
  return { version: 1, emulators };
}

/**
 * Persiste a lista completa no JSON (appState grava em disco na hora — sem debounce).
 * @param {string} userDataPath
 * @param {Emulator[]} emulators
 */
function saveEmulators(userDataPath, emulators) {
  const normalized = emulators
    .map(normalizeEmulatorEntry)
    .filter(Boolean)
    .map((e) => ({
      id: e.id || crypto.randomUUID(),
      name: e.name,
      executablePath: e.executablePath,
      supportedExtensions: normalizeExtensionList(e.supportedExtensions || []),
    }));
  appState.setEmulators(userDataPath, normalized);
}

/** Identifica o PCSX2 pelo ID, nome ou executável configurado. */
function isPcsx2Emulator(entry) {
  return [entry?.id, entry?.name, entry?.executablePath].some(value =>
    String(value || '').toLowerCase().includes('pcsx2')
  );
}

/**
 * Todas as entradas que declaram suporte à extensão (ordem de cadastro).
 * @param {Emulator[]} emulators
 * @param {string} extension — ex.: ".iso"
 * @returns {Emulator[]}
 */
function findEmulatorsForExtension(emulators, extension) {
  const ext = extension.startsWith(".") ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  return emulators.filter((e) => e.supportedExtensions.includes(ext));
}

/**
 * @deprecated Prefira findEmulatorsForExtension
 */
function findEmulatorForExtension(emulators, extension) {
  const all = findEmulatorsForExtension(emulators, extension);
  return all.length ? all[0] : null;
}

module.exports = {
  loadEmulators,
  saveEmulators,
  normalizeExtensionList,
  isPcsx2Emulator,
  findEmulatorsForExtension,
  findEmulatorForExtension,
};
