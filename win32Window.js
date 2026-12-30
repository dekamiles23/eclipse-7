'use strict';

const { execFile } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const SOURCE_SCRIPT_PATH = path.join(__dirname, 'win32Window.ps1');
const SCRIPT_PATH = /app\.asar[\\/]/i.test(SOURCE_SCRIPT_PATH)
  ? path.join(os.tmpdir(), `eclipse7-win32Window-${process.pid}.ps1`)
  : SOURCE_SCRIPT_PATH;
let extractedScript = null;

function ensureScriptAvailable() {
  if (SCRIPT_PATH === SOURCE_SCRIPT_PATH) return;
  const content = fs.readFileSync(SOURCE_SCRIPT_PATH, 'utf8');
  if (extractedScript !== content) {
    fs.writeFileSync(SCRIPT_PATH, content, 'utf8');
    extractedScript = content;
  }
}

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeWindow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const left = numberOrZero(raw.Left ?? raw.left ?? raw.x ?? raw.rect?.x);
  const top = numberOrZero(raw.Top ?? raw.top ?? raw.y ?? raw.rect?.y);
  const right = numberOrZero(raw.Right ?? raw.right ?? raw.rect?.x + numberOrZero(raw.rect?.width));
  const bottom = numberOrZero(raw.Bottom ?? raw.bottom ?? raw.rect?.y + numberOrZero(raw.rect?.height));
  const hwnd = String(raw.Hwnd ?? raw.hwnd ?? '');
  if (!hwnd || hwnd === '0') return null;

  return {
    hwnd,
    pid: numberOrZero(raw.Pid ?? raw.pid),
    rootPid: numberOrZero(raw.RootPid ?? raw.rootPid),
    processName: String(raw.ProcessName ?? raw.processName ?? ''),
    title: String(raw.Title ?? raw.title ?? ''),
    visible: raw.Visible !== false && raw.visible !== false,
    iconic: Boolean(raw.Iconic ?? raw.iconic ?? false),
    foreground: Boolean(raw.Foreground ?? raw.foreground ?? false),
    dpi: numberOrZero(raw.Dpi ?? raw.dpi) || 96,
    rect: {
      x: left,
      y: top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top)
    }
  };
}

function parseJsonOutput(stdout) {
  // PowerShell pode incluir caracteres de controle brutos nos títulos das janelas.
  // Substituí-los também fora das strings preserva um JSON válido.
  return JSON.parse(String(stdout).replace(/[\u0000-\u001F]/g, ' '));
}

function parseWindows(stdout) {
  if (typeof stdout !== 'string' || !stdout.trim()) return [];
  const parsed = parseJsonOutput(stdout);
  const values = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.windows) ? parsed.windows : [parsed];
  return values.map(normalizeWindow).filter(Boolean);
}

function normalizeProcessName(value) {
  return path.win32.basename(String(value || '').trim()).replace(/\.exe$/i, '').toLowerCase();
}

const EMULATOR_PROCESS_FAMILIES = ['pcsx2', 'duckstation', 'dolphin', 'project64', 'redream', 'ppsspp'];

function emulatorProcessFamily(value) {
  const name = normalizeProcessName(value);
  return EMULATOR_PROCESS_FAMILIES.find(family => name.includes(family)) || null;
}

function processNamesMatch(candidate, target) {
  const left = normalizeProcessName(candidate);
  const right = normalizeProcessName(target);
  if (!left || !right) return false;
  if (left === right) return true;

  // Versões Qt/SDL, x64 e nightly podem ter nomes diferentes, mas pertencem
  // ao mesmo emulador e devem permanecer associados à mesma sessão.
  const leftFamily = emulatorProcessFamily(left);
  const rightFamily = emulatorProcessFamily(right);
  if (leftFamily && leftFamily === rightFamily) return true;

  if (left.length < 4 || right.length < 4) return false;
  return left.startsWith(right) || right.startsWith(left);
}

function area(window) {
  return window.rect.width * window.rect.height;
}

function byBestWindow(left, right) {
  if (left.foreground !== right.foreground) return left.foreground ? -1 : 1;
  return area(right) - area(left);
}

function normalizeTitle(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function isSteamShellProcess(value) {
  const name = normalizeProcessName(value);
  return name === 'steam' || name.startsWith('steamwebhelper');
}

function isSteamAppProcess(value) {
  return /^steam_app_\d+$/.test(normalizeProcessName(value));
}

/**
 * Escolhe somente uma janela relacionada ao processo. Se o PID exato não
 * existir, o nome serve apenas como fallback quando há uma candidata clara.
 * Para Steam, AppID e título exato permitem recuperar a janela quando o log
 * ainda não forneceu o PID, sem escolher uma janela ambígua.
 */
function selectGameWindow(windows, options = {}) {
  const pid = numberOrZero(options.pid);
  const excluded = new Set((options.excludeHandles || []).map(String));
  const candidates = (windows || [])
    .map(normalizeWindow)
    .filter(window => window && !excluded.has(window.hwnd) && window.visible && !window.iconic &&
      window.rect.width > 0 && window.rect.height > 0);
  const appId = options.appId == null ? '' : String(options.appId).trim();
  const expectedTitle = options.gameName ? normalizeTitle(options.gameName) : '';
  const expectedAppProcess = appId ? `steam_app_${appId}` : null;
  const processFamily = options.processName ? emulatorProcessFamily(options.processName) : null;
  const named = options.processName
    ? candidates.filter(window => processNamesMatch(window.processName, options.processName))
    : [];
  const titleMatches = expectedTitle ? candidates.filter(window => {
    if (window.pid <= 0 && window.rootPid <= 0) return false;
    const title = normalizeTitle(window.title);
    const matchesGame = options.titleContains ? title.includes(expectedTitle) : title === expectedTitle;
    if (!matchesGame) return false;
    if (processFamily && emulatorProcessFamily(window.processName) !== processFamily) return false;
    if (isSteamShellProcess(window.processName)) return false;
    const processName = normalizeProcessName(window.processName);
    if (isSteamAppProcess(processName) && processName !== expectedAppProcess) return false;
    return true;
  }) : [];

  // Com duas instâncias do mesmo emulador, um título único identifica a nova
  // janela do jogo sem depender apenas do PID antigo.
  if (options.titleContains && expectedTitle && options.processName && titleMatches.length === 1) {
    const titled = titleMatches[0];
    const titledPid = Number(titled.pid || titled.rootPid) || null;
    if (!pid || titledPid !== pid) return titled;
  }

  if (pid) {
    const exact = candidates.filter(window => window.pid === pid || window.rootPid === pid);
    if (exact.length) {
      const current = exact.sort(byBestWindow)[0];
      if (options.processName && emulatorProcessFamily(options.processName)) {
        const alternatives = named.filter(window =>
          window.hwnd !== current.hwnd && window.foreground &&
          window.pid !== pid && window.rootPid !== pid
        );
        if (alternatives.length === 1 && !current.foreground) return alternatives[0];
      }
      return current;
    }
  }

  if (options.processName && (pid || options.allowProcessName)) {
    if (named.length === 1 && !options.requireTitle) return named[0];
    const foreground = named.filter(window => window.foreground);
    if (foreground.length === 1 && !options.requireTitle) return foreground[0];
  }

  if (appId) {
    const appProcess = `steam_app_${appId}`;
    const appMatches = candidates.filter(window =>
      (window.pid > 0 || window.rootPid > 0) &&
      normalizeProcessName(window.processName) === normalizeProcessName(appProcess)
    );
    if (appMatches.length === 1) return appMatches[0];
  }

  if (titleMatches.length === 1) return titleMatches[0];
  return null;
}

function queryWindows() {
  return new Promise((resolve, reject) => {
    try {
      ensureScriptAvailable();
    } catch (error) {
      reject(new Error(`Não foi possível preparar o script Win32: ${error.message}`));
      return;
    }
    execFile('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy', 'Bypass',
      '-File', SCRIPT_PATH
    ], {
      windowsHide: true,
      timeout: 10000,
      maxBuffer: 8 * 1024 * 1024
    }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr?.trim() || error.message || 'Falha ao consultar janelas Win32.'));
        return;
      }
      try {
        resolve(parseWindows(stdout));
      } catch (parseError) {
        reject(new Error(`Resposta inválida do Win32: ${parseError.message}`));
      }
    });
  });
}

let queryQueue = Promise.resolve();
// O cierre não deve ficar atrás das consultas de polling do overlay.
let closeQueue = Promise.resolve();

function listWindows() {
  const result = queryQueue.then(queryWindows, queryWindows);
  queryQueue = result.catch(() => {});
  return result;
}

function closeWindow(hwnd) {
  if (!hwnd || String(hwnd) === '0') return Promise.resolve(false);
  const result = closeQueue.then(() => new Promise((resolve, reject) => {
    try {
      ensureScriptAvailable();
    } catch (error) {
      reject(new Error(`Não foi possível preparar o script Win32: ${error.message}`));
      return;
    }
    execFile('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy', 'Bypass',
      '-File', SCRIPT_PATH,
      '-CloseHwnd', String(hwnd)
    ], {
      windowsHide: true,
      timeout: 10000,
      maxBuffer: 1024 * 1024
    }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr?.trim() || error.message || 'Falha ao solicitar o fechamento da janela.'));
        return;
      }
      try {
        const parsed = parseJsonOutput(stdout);
        resolve(parsed?.success === true);
      } catch (parseError) {
        reject(new Error(`Resposta inválida do Win32: ${parseError.message}`));
      }
    });
  }));
  closeQueue = result.catch(() => {});
  return result;
}

module.exports = {
  SCRIPT_PATH,
  listWindows,
  closeWindow,
  parseWindows,
  normalizeWindow,
  selectGameWindow,
  normalizeProcessName,
  processNamesMatch
};
