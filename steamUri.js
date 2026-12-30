'use strict';

const fs = require('node:fs');
const path = require('node:path');

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validAppId(value) {
  if (value === null || value === undefined) return null;
  const id = String(value).trim();
  return /^\d+$/.test(id) ? id : null;
}

/**
 * Converte URIs Steam e caminhos corrompidos em uma URI canônica.
 * Exemplos: steam://run/730, steam:\run\730 e .\steam:\run\730.
 */
function normalizeSteamUri(value) {
  const input = clean(value);
  if (!input) return null;
  const match = /(?:^|[\\/])steam:[\\/]+(?:run|rungameid)[\\/]+(\d+)(?:\.steam)?[\\/]?$/i.exec(input);
  return match ? `steam://run/${match[1]}` : null;
}

function getSteamAppId(value, fallback) {
  const explicit = validAppId(fallback);
  if (explicit) return explicit;

  const uri = normalizeSteamUri(value);
  if (uri) return uri.slice(uri.lastIndexOf('/') + 1);

  const input = clean(value);
  if (!input) return null;
  const basename = path.win32.basename(input).replace(/\.steam$/i, '').trim();
  return validAppId(basename);
}

/**
 * Resolve também arquivos .steam cujo conteúdo contém a URI do jogo.
 * A leitura é somente leitura e ocorre apenas quando o AppID não pode
 * ser obtido diretamente do caminho ou dos metadados.
 */
function resolveSteamAppId(value, fallback) {
  const direct = getSteamAppId(value, fallback);
  if (direct) return direct;

  const input = clean(value);
  if (!input || path.win32.extname(input).toLowerCase() !== '.steam') return null;

  try {
    if (!fs.existsSync(input)) return null;
    const content = fs.readFileSync(input, 'utf8').trim();
    return content ? getSteamAppId(content) : null;
  } catch (_) {
    return null;
  }
}

function isSteamPath(value) {
  const input = clean(value);
  return /(?:^|[\\/])steam:/i.test(input) || path.win32.extname(input).toLowerCase() === '.steam';
}

module.exports = {
  normalizeSteamUri,
  getSteamAppId,
  resolveSteamAppId,
  isSteamPath
};
