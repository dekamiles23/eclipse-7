/**
 * keysStore.js — Armazena API keys de forma segura no processo principal.
 * As chaves ficam em <userData>/keys.json, NUNCA são enviadas ao renderer.
 * O renderer só recebe um booleano indicando se a chave está configurada.
 */

const fs   = require("fs");
const path = require("path");
const crypto = require("crypto");

const KEYS_FILE = "keys.json";

// Chave de ofuscação derivada do appId — não é criptografia forte,
// mas impede leitura trivial do arquivo JSON por curiosos.
const OBFUSCATION_KEY = "eclipse7-sagile-launcher-keys-v1";

function _xor(text, key) {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    out += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

function _encode(value) {
  if (!value) return "";
  return Buffer.from(_xor(value, OBFUSCATION_KEY)).toString("base64");
}

function _decode(encoded) {
  if (!encoded) return "";
  try {
    return _xor(Buffer.from(encoded, "base64").toString(), OBFUSCATION_KEY);
  } catch (_) { return ""; }
}

/** @param {string} userDataRoot */
function _keysPath(userDataRoot) {
  return path.join(userDataRoot, KEYS_FILE);
}

/**
 * Lê todas as keys do disco (decodificadas).
 * @param {string} userDataRoot
 * @returns {{ rawg: string, tgdb: string, igdbClientId: string, igdbClientSecret: string }}
 */
function loadKeys(userDataRoot) {
  try {
    const fp = _keysPath(userDataRoot);
    if (!fs.existsSync(fp)) return _empty();
    const raw = JSON.parse(fs.readFileSync(fp, "utf8"));
    return {
      rawg:             _decode(raw.rawg             || ""),
      tgdb:             _decode(raw.tgdb             || ""),
      igdbClientId:     _decode(raw.igdbClientId     || ""),
      igdbClientSecret: _decode(raw.igdbClientSecret || ""),
    };
  } catch (_) { return _empty(); }
}

/**
 * Salva as keys no disco (codificadas).
 * @param {string} userDataRoot
 * @param {{ rawg?: string, tgdb?: string, igdbClientId?: string, igdbClientSecret?: string }} keys
 */
function saveKeys(userDataRoot, keys) {
  const current = loadKeys(userDataRoot);
  const merged = {
    rawg:             keys.rawg             !== undefined ? keys.rawg             : current.rawg,
    tgdb:             keys.tgdb             !== undefined ? keys.tgdb             : current.tgdb,
    igdbClientId:     keys.igdbClientId     !== undefined ? keys.igdbClientId     : current.igdbClientId,
    igdbClientSecret: keys.igdbClientSecret !== undefined ? keys.igdbClientSecret : current.igdbClientSecret,
  };
  const encoded = {
    rawg:             _encode(merged.rawg),
    tgdb:             _encode(merged.tgdb),
    igdbClientId:     _encode(merged.igdbClientId),
    igdbClientSecret: _encode(merged.igdbClientSecret),
  };
  fs.mkdirSync(path.dirname(_keysPath(userDataRoot)), { recursive: true });
  fs.writeFileSync(_keysPath(userDataRoot), JSON.stringify(encoded, null, 2), "utf8");
}

/**
 * Retorna apenas indicadores booleanos — NUNCA os valores reais.
 * Este é o único dado enviado ao renderer.
 * @param {string} userDataRoot
 */
function getKeysStatus(userDataRoot) {
  const keys = loadKeys(userDataRoot);
  return {
    rawg:             !!keys.rawg,
    tgdb:             !!keys.tgdb,
    igdbClientId:     !!keys.igdbClientId,
    igdbClientSecret: !!keys.igdbClientSecret,
  };
}

function _empty() {
  return { rawg: "", tgdb: "", igdbClientId: "", igdbClientSecret: "" };
}

module.exports = { loadKeys, saveKeys, getKeysStatus };
