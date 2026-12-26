'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs');

const COMMAND_TIMEOUT_MS = 10000;

function run(command, args) {
  return new Promise((resolve, reject) => {
    execFile(command, args, {
      timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true
    }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

function isNoResult(error) {
  return Number(error?.code) === 1 && !String(error?.stdout || '').trim();
}

function windowNumber(value) {
  const text = String(value ?? '').trim();
  if (!text) return 0;
  if (/^0x[0-9a-f]+$/i.test(text)) return Number.parseInt(text.slice(2), 16);
  const number = Number(text);
  return Number.isFinite(number) ? number : 0;
}

function parseWindowIds(stdout) {
  return new Set(
    String(stdout || '')
      .split(/\s+/)
      .map(windowNumber)
      .filter(id => id > 0)
  );
}

function parseWmctrlLine(line) {
  const match = String(line || '').match(
    /^(\S+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(\d+)\s+(\d+)\s+(-?\d+)\s+(\S+)(?:\s+(.*))?$/
  );
  if (!match) return null;

  const pid = Number(match[7]);
  return {
    hwnd: match[1],
    pid,
    rootPid: pid,
    processName: '',
    title: (match[9] || '').trim(),
    visible: true,
    iconic: false,
    foreground: false,
    dpi: 96,
    rect: {
      x: Number(match[3]),
      y: Number(match[4]),
      width: Number(match[5]),
      height: Number(match[6])
    }
  };
}

function readProcessName(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return '';
  try {
    return fs.readFileSync(`/proc/${pid}/comm`, 'utf8').trim();
  } catch (_) {
    return '';
  }
}

async function getVisibleWindowIds() {
  try {
    const { stdout } = await run('xdotool', ['search', '--onlyvisible', '--name', '.*']);
    return parseWindowIds(stdout);
  } catch (error) {
    if (isNoResult(error)) return new Set();
    throw error;
  }
}

async function getActiveWindowId() {
  try {
    const { stdout } = await run('xdotool', ['getactivewindow']);
    return windowNumber(stdout);
  } catch (error) {
    if (isNoResult(error)) return 0;
    throw error;
  }
}

async function queryWindows() {
  try {
    const [listing, visibleIds, activeId] = await Promise.all([
      run('wmctrl', ['-l', '-G', '-p']),
      getVisibleWindowIds(),
      getActiveWindowId()
    ]);

    return String(listing.stdout || '')
      .split(/\r?\n/)
      .map(parseWmctrlLine)
      .filter(Boolean)
      .filter(window => visibleIds.has(windowNumber(window.hwnd)))
      .map(window => ({
        ...window,
        processName: readProcessName(window.pid),
        foreground: windowNumber(window.hwnd) === activeId
      }));
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new Error('Para o overlay Linux, instale as ferramentas wmctrl e xdotool.');
    }
    throw new Error(`Falha ao consultar janelas Linux: ${error?.stderr?.trim() || error?.message || 'erro desconhecido'}`);
  }
}

let queryQueue = Promise.resolve();
let closeQueue = Promise.resolve();

function listWindows() {
  const result = queryQueue.then(queryWindows, queryWindows);
  queryQueue = result.catch(() => {});
  return result;
}

function closeWindow(hwnd) {
  if (!hwnd || String(hwnd) === '0') return Promise.resolve(false);
  const result = closeQueue.then(async () => {
    try {
      await run('wmctrl', ['-i', '-c', String(hwnd)]);
      return true;
    } catch (error) {
      throw new Error(`Falha ao solicitar o fechamento da janela Linux: ${error?.stderr?.trim() || error?.message || 'erro desconhecido'}`);
    }
  });
  closeQueue = result.catch(() => {});
  return result;
}

// A seleção é compartilhada com o Windows; somente a listagem e o fechamento
// precisam de comandos nativos diferentes em cada sistema.
function selectGameWindow(...args) {
  return require('./win32Window').selectGameWindow(...args);
}

module.exports = {
  listWindows,
  closeWindow,
  selectGameWindow,
  parseWmctrlLine,
  parseWindowIds,
  windowNumber
};
