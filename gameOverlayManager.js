'use strict';

const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const defaultWindowProvider = require('./windowProvider');
const { selectGameWindow } = defaultWindowProvider;

function isDestroyed(window) {
  return !window || (typeof window.isDestroyed === 'function' && window.isDestroyed());
}

function handleToString(handle) {
  if (handle === null || handle === undefined) return '';
  if (typeof handle === 'string') return handle;
  if (typeof handle.readBigUInt64LE === 'function' && handle.length >= 8) {
    return handle.readBigUInt64LE().toString();
  }
  if (typeof handle.readUInt32LE === 'function' && handle.length >= 4) {
    return handle.readUInt32LE().toString();
  }
  return String(handle);
}

function validBounds(bounds) {
  return bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y) &&
    Number.isFinite(bounds.width) && Number.isFinite(bounds.height) &&
    bounds.width > 0 && bounds.height > 0;
}

class GameOverlayManager {
  constructor(options = {}) {
    this.BrowserWindow = options.BrowserWindow;
    this.screen = options.screen;
    this.provider = options.windowProvider || defaultWindowProvider;
    this.overlayHtmlPath = options.overlayHtmlPath || path.join(__dirname, 'overlay.html');
    this.overlayPreloadPath = options.overlayPreloadPath || path.join(__dirname, 'overlayPreload.js');
    this.exitButtonHtmlPath = options.exitButtonHtmlPath || path.join(__dirname, 'exitButton.html');
    this.exitButtonPreloadPath = options.exitButtonPreloadPath || path.join(__dirname, 'exitButtonPreload.js');
    this.exitButtonWidth = options.exitButtonWidth || 154;
    this.exitButtonHeight = options.exitButtonHeight || 44;
    this.exitButtonMargin = options.exitButtonMargin ?? 12;
    this.killProcess = options.killProcess || (pid => process.kill(pid));
    this.pollIntervalMs = options.pollIntervalMs || 750;
    this.acquisitionTimeoutMs = options.acquisitionTimeoutMs || 120000;
    this.discoveryExitGraceMs = options.discoveryExitGraceMs ?? 6000;
    this.processIsAlive = options.processIsAlive || (pid => {
      try { process.kill(pid, 0); return true; }
      catch (_) { return false; }
    });
    this.sessions = new Map();
    this.excludedHandles = new Set();
    this.suspended = false;
    this.diagnostic = options.diagnostic === true;
    this.diagnosticFile = options.diagnosticFile || path.join(os.tmpdir(), 'eclipse7-overlay-diagnostic.log');

    if (this.diagnostic) {
      try { fs.writeFileSync(this.diagnosticFile, '', 'utf8'); } catch (_) {}
    }

    if (!this.BrowserWindow) {
      throw new TypeError('GameOverlayManager requer BrowserWindow.');
    }
    this.logDiagnostic('manager-ready', { pid: process.pid });
  }

  logDiagnostic(event, details = {}) {
    if (!this.diagnostic) return;
    try {
      const line = `[${new Date().toISOString()}] ${event} ${JSON.stringify(details)}\n`;
      fs.appendFileSync(this.diagnosticFile, line, 'utf8');
    } catch (_) {}
  }

  setLauncherHandle(handle) {
    const value = handleToString(handle);
    if (value) this.excludedHandles.add(value);
  }

  createSession({ id, pid = null, appId = null, processName = null, gameName = null, settings = {}, assets = {}, onTimeout = null, discoverByProcess = false }) {
    if (id === null || id === undefined) return null;
    const key = String(id);
    if (this.sessions.has(key)) return this.sessions.get(key);

    const frame = ['tv1', 'tv2'].includes(settings.frame) ? settings.frame : 'none';
    const oldTv = settings.oldTv === true;
    if (frame === 'none' && !oldTv) {
      this.logDiagnostic('session-skipped', { id: key, frame, oldTv });
      return null;
    }

    const record = {
      id: key,
      pid: null,
      pids: new Set(),
      appId: appId == null ? null : String(appId),
      processName: processName || null,
      gameName: gameName || null,
      discovery: Boolean(appId),
      discoveryAllowed: Boolean(appId || discoverByProcess),
      discoveryByProcess: Boolean(discoverByProcess && !appId),
      onTimeout: typeof onTimeout === 'function' ? onTimeout : null,
      emptySince: null,
      settings: { frame, oldTv },
      assets: { ...assets },
      window: null,
      exitButton: null,
      exitButtonReady: false,
      exitButtonVisible: false,
      hwnd: null,
      gamePid: null,
      ready: false,
      visible: false,
      bounds: null,
      pollTimer: null,
      query: null,
      stopped: false,
      foundWindow: false,
      attachingAt: Date.now()
    };
    this.sessions.set(key, record);
    this.logDiagnostic('session-created', {
      id: key, pid, appId: record.appId, processName: record.processName,
      gameName: record.gameName, frame, oldTv, discoverByProcess
    });
    if (pid) {
      this.attachPid(key, pid, processName);
    } else if (record.discovery) {
      // O Steam pode demorar a escrever o PID no log. Mantém a sessão
      // procurando a janela real em vez de descartar os efeitos agora.
      this.ensureWindow(record);
      this.startPolling(record);
    }
    return record;
  }

  startPolling(record) {
    if (record.stopped) return;
    if (!record.pollTimer) {
      record.pollTimer = setInterval(() => this.poll(record), this.pollIntervalMs);
      record.pollTimer.unref?.();
    }
    this.poll(record);
  }

  enableDiscovery(id) {
    const record = this.sessions.get(String(id));
    if (!record || record.stopped || !record.discoveryAllowed) {
      this.logDiagnostic('discovery-rejected', { id: String(id) });
      return false;
    }
    record.discovery = true;
    this.logDiagnostic('discovery-enabled', { id: record.id, processName: record.processName });
    if (!record.pollTimer) {
      this.ensureWindow(record);
      this.startPolling(record);
    } else {
      this.poll(record);
    }
    return true;
  }

  attachPid(id, pid, processName = null) {
    const record = this.sessions.get(String(id));
    const numericPid = Number(pid);
    if (!record || record.stopped || !Number.isFinite(numericPid) || numericPid <= 0) {
      this.logDiagnostic('attach-rejected', { id: String(id), pid, processName });
      return false;
    }

    record.pid = numericPid;
    record.pids.add(numericPid);
    if (processName) record.processName = processName;
    record.attachingAt = Date.now();
    record.emptySince = null;
    this.logDiagnostic('attach', { id: record.id, pid: numericPid, processName: record.processName });
    this.ensureWindow(record);
    this.startPolling(record);
    return true;
  }

  detachPid(id, pid) {
    const record = this.sessions.get(String(id));
    if (!record) return 0;
    const numericPid = Number(pid);
    record.pids.delete(numericPid);
    if (record.pid === numericPid) record.pid = record.pids.values().next().value || null;
    if (Number(record.gamePid) === numericPid) record.gamePid = record.pid;
    if (!record.pids.size) this.hide(record);
    return record.pids.size;
  }

  ensureWindow(record) {
    if (!isDestroyed(record.window)) return;

    const window = new this.BrowserWindow({
      width: 800,
      height: 600,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      webPreferences: {
        preload: this.overlayPreloadPath,
        contextIsolation: true,
        nodeIntegration: false
      }
    });
    record.window = window;
    record.ready = false;
    record.visible = false;
    this.setLauncherHandle(window.getNativeWindowHandle?.());

    try { window.setIgnoreMouseEvents(true, { forward: true }); }
    catch (_) {
      try { window.setIgnoreMouseEvents(true); } catch (_) {}
    }
    try { window.setAlwaysOnTop(true, 'screen-saver'); }
    catch (_) {
      try { window.setAlwaysOnTop(true); } catch (_) {}
    }
    window.setMenu?.(null);

    window.webContents?.on?.('did-finish-load', () => {
      if (record.stopped) return;
      record.ready = true;
      this.logDiagnostic('overlay-ready', { id: record.id });
      this.sendUpdate(record);
      if (record.bounds) this.show(record);
    });
    window.webContents?.on?.('did-fail-load', (_event, errorCode, errorDescription) => {
      this.logDiagnostic('overlay-load-failed', { id: record.id, errorCode, errorDescription });
    });
    window.webContents?.on?.('console-message', (event, level, message) => {
      const text = typeof event?.message === 'string' ? event.message : message;
      if (text) this.logDiagnostic('renderer-console', { id: record.id, level, text: String(text) });
    });
    window.on?.('closed', () => {
      if (record.window === window) {
        record.window = null;
        record.ready = false;
        record.visible = false;
        this.hideExitButton(record);
      }
    });

    try {
      const loading = window.loadFile(this.overlayHtmlPath);
      if (loading?.catch) loading.catch(error => {
        this.logDiagnostic('overlay-load-error', { id: record.id, error: error?.message || String(error) });
        this.hide(record);
      });
    } catch (error) {
      this.logDiagnostic('overlay-load-error', { id: record.id, error: error?.message || String(error) });
      this.hide(record);
    }
    this.ensureExitButton(record);
  }

  ensureExitButton(record) {
    if (!isDestroyed(record.exitButton)) return;

    const button = new this.BrowserWindow({
      width: this.exitButtonWidth,
      height: this.exitButtonHeight,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: false,
      webPreferences: {
        preload: this.exitButtonPreloadPath,
        contextIsolation: true,
        nodeIntegration: false
      }
    });
    record.exitButton = button;
    record.exitButtonReady = false;
    record.exitButtonVisible = false;
    this.setLauncherHandle(button.getNativeWindowHandle?.());
    button.setMenu?.(null);
    try { button.setAlwaysOnTop(true, 'screen-saver'); } catch (_) {}

    button.webContents?.on?.('did-finish-load', () => {
      if (record.stopped) return;
      record.exitButtonReady = true;
      this.showExitButton(record);
    });
    button.on?.('closed', () => {
      if (record.exitButton === button) {
        record.exitButton = null;
        record.exitButtonReady = false;
        record.exitButtonVisible = false;
      }
    });

    try {
      const loading = button.loadFile(this.exitButtonHtmlPath, {
        query: { sessionId: record.id }
      });
      if (loading?.catch) loading.catch(() => this.hideExitButton(record));
    } catch (_) {
      this.hideExitButton(record);
    }
  }

  sendUpdate(record) {
    if (record.stopped || !record.ready || isDestroyed(record.window)) return;
    this.logDiagnostic('overlay-update', { id: record.id, settings: record.settings, assets: record.assets });
    record.window.webContents.send('overlay:update', {
      settings: { ...record.settings, intro: false },
      assets: record.assets
    });
  }

  toDip(rect, dpi) {
    if (!validBounds(rect)) return null;
    const physical = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    try {
      if (this.screen && typeof this.screen.screenToDipRect === 'function') {
        const converted = this.screen.screenToDipRect(null, physical);
        if (validBounds(converted)) {
          return {
            x: Math.round(converted.x),
            y: Math.round(converted.y),
            width: Math.round(converted.width),
            height: Math.round(converted.height)
          };
        }
      }
    } catch (_) {}

    const scale = (Number(dpi) || 96) / 96;
    const converted = {
      x: Math.round(rect.x / scale),
      y: Math.round(rect.y / scale),
      width: Math.round(rect.width / scale),
      height: Math.round(rect.height / scale)
    };
    return validBounds(converted) ? converted : null;
  }

  findWindow(record, windows) {
    // Preferir o PID da janela que já foi identificada evita voltar para um
    // launcher quando o jogo abre um segundo processo.
    const pids = [...new Set([record.gamePid, ...record.pids]
      .map(Number)
      .filter(pid => Number.isFinite(pid) && pid > 0))];
    for (const pid of pids) {
      const found = selectGameWindow(windows, {
        pid,
        processName: record.processName,
        gameName: record.discoveryByProcess ? record.gameName : null,
        titleContains: record.discoveryByProcess,
        excludeHandles: [...this.excludedHandles]
      });
      if (found) return found;
    }
    if (record.discovery) {
      return selectGameWindow(windows, {
        appId: record.appId,
        gameName: record.gameName,
        processName: record.discoveryByProcess ? record.processName : null,
        allowProcessName: record.discoveryByProcess,
        titleContains: record.discoveryByProcess,
        requireTitle: record.discoveryByProcess && pids.length === 0,
        excludeHandles: [...this.excludedHandles]
      });
    }
    return null;
  }

  finishDiscovery(record) {
    const callback = record.onTimeout;
    this.stop(record.id);
    try { callback?.(); } catch (_) {}
  }

  hasAliveProcess(record) {
    for (const pid of record.pids) {
      try {
        if (this.processIsAlive(pid)) return true;
      } catch (_) {
        // Em caso de erro na consulta, preserva a sessão por segurança.
        return true;
      }
    }
    return false;
  }

  async poll(record) {
    if (record.stopped || record.query) return;
    if (this.suspended || (!record.pids.size && !record.discovery)) {
      this.hide(record);
      return;
    }
    if (!record.foundWindow && Date.now() - record.attachingAt > this.acquisitionTimeoutMs) {
      this.logDiagnostic('acquisition-timeout', { id: record.id, discovery: record.discovery });
      if (record.discovery) {
        this.finishDiscovery(record);
        return;
      }
      if (record.pollTimer) clearInterval(record.pollTimer);
      record.pollTimer = null;
      this.hide(record);
      return;
    }

    try {
      if (isDestroyed(record.window)) this.ensureWindow(record);
      if (isDestroyed(record.exitButton)) this.ensureExitButton(record);
    } catch (_) {
      this.hide(record);
      return;
    }

    record.query = true;
    try {
      const windows = await this.provider.listWindows();
      if (record.stopped) return;
      const found = this.findWindow(record, windows);
      if (!found) {
        record.bounds = null;
        // Não reutilize um HWND antigo: ele pode pertencer a outra janela.
        record.hwnd = null;
        this.hide(record);
        if (record.discovery && record.foundWindow) {
          if (this.hasAliveProcess(record)) {
            // Janela minimizada ou temporariamente ausente não significa que
            // o jogo fechou; continua procurando sem restaurar o launcher.
            record.emptySince = null;
          } else {
            if (!record.emptySince) record.emptySince = Date.now();
            if (Date.now() - record.emptySince >= this.discoveryExitGraceMs) {
              this.finishDiscovery(record);
            }
          }
        }
        return;
      }

      const bounds = this.toDip(found.rect, found.dpi);
      if (!bounds) {
        this.hide(record);
        return;
      }
      record.foundWindow = true;
      record.emptySince = null;
      record.hwnd = found.hwnd;
      const foundPid = Number(found.pid || found.rootPid) || null;
      if (foundPid && !record.pids.has(foundPid)) record.pids.add(foundPid);
      if (foundPid) record.pid = foundPid;
      record.gamePid = foundPid || record.gamePid;
      this.logDiagnostic('window-found', {
        id: record.id, hwnd: found.hwnd, pid: foundPid,
        processName: found.processName, title: found.title
      });
      record.bounds = bounds;
      if (!isDestroyed(record.window)) record.window.setBounds(bounds);
      this.positionExitButton(record);
      this.show(record);
    } catch (error) {
      this.logDiagnostic('poll-error', { id: record.id, error: error?.message || String(error) });
      if (!record.stopped) this.hide(record);
    } finally {
      record.query = false;
    }
  }

  positionExitButton(record) {
    if (!record.bounds || isDestroyed(record.exitButton)) return;
    const margin = this.exitButtonMargin;
    const x = record.bounds.x + Math.max(0, record.bounds.width - this.exitButtonWidth - margin);
    const y = record.bounds.y + Math.max(0, record.bounds.height - this.exitButtonHeight - margin);
    record.exitButton.setBounds({
      x,
      y,
      width: this.exitButtonWidth,
      height: this.exitButtonHeight
    });
  }

  showExitButton(record) {
    if (record.stopped || this.suspended || !record.bounds || !record.exitButtonReady || isDestroyed(record.exitButton)) return;
    try {
      this.positionExitButton(record);
      record.exitButton.setAlwaysOnTop(true, 'screen-saver');
      record.exitButton.showInactive();
      record.exitButtonVisible = true;
    } catch (_) {
      record.exitButtonVisible = false;
    }
  }

  hideExitButton(record) {
    if (isDestroyed(record.exitButton) || !record.exitButtonVisible) return;
    try { record.exitButton.hide(); } catch (_) {}
    record.exitButtonVisible = false;
  }

  show(record) {
    if (record.stopped || this.suspended || !record.ready || !record.bounds || isDestroyed(record.window)) return;
    try {
      record.window.setBounds(record.bounds);
      if (typeof record.window.showInactive === 'function') record.window.showInactive();
      else record.window.show();
      record.visible = true;
      this.logDiagnostic('overlay-shown', { id: record.id, bounds: record.bounds });
      this.showExitButton(record);
    } catch (_) {
      record.visible = false;
    }
  }

  hide(record) {
    this.hideExitButton(record);
    if (isDestroyed(record.window) || !record.visible) return;
    this.logDiagnostic('overlay-hidden', { id: record.id });
    try { record.window.hide(); } catch (_) {}
    record.visible = false;
  }

  setSuspended(value) {
    this.suspended = Boolean(value);
    if (this.suspended) {
      for (const record of this.sessions.values()) this.hide(record);
      return;
    }
    for (const record of this.sessions.values()) this.poll(record);
  }

  stop(id) {
    const key = String(id);
    const record = this.sessions.get(key);
    if (!record) return;
    this.logDiagnostic('session-stopped', { id: key });
    record.stopped = true;
    if (record.pollTimer) clearInterval(record.pollTimer);
    record.pollTimer = null;
    this.sessions.delete(key);
    for (const window of [record.window, record.exitButton]) {
      if (isDestroyed(window)) continue;
      try { window.close(); }
      catch (_) {
        try { window.destroy(); } catch (_) {}
      }
    }
    record.window = null;
    record.exitButton = null;
    record.ready = false;
    record.exitButtonReady = false;
    record.visible = false;
    record.exitButtonVisible = false;
  }

  hasSession(id) {
    return this.sessions.has(String(id));
  }

  async getActiveGamePid(id) {
    const record = this.sessions.get(String(id));
    if (!record || record.stopped || (!record.pids.size && !record.discovery)) return null;

    // Leave provider errors to the caller: a transient Win32 failure must not
    // be interpreted as the game having closed.
    const windows = await this.provider.listWindows();
    if (record.stopped) return null;
    const found = this.findWindow(record, windows);
    if (!found) return null;
    const pid = Number(found.pid || found.rootPid) || null;
    return pid && pid > 0 ? pid : null;
  }

  getExitButtonWindow(id) {
    const record = this.sessions.get(String(id));
    return record && !isDestroyed(record.exitButton) ? record.exitButton : null;
  }

  async exitSession(id) {
    const record = this.sessions.get(String(id));
    if (!record || record.stopped) return { ok: false, error: 'Sessão de jogo não encontrada.' };

    if (record.hwnd && typeof this.provider.closeWindow === 'function') {
      try {
        const closed = await this.provider.closeWindow(record.hwnd);
        if (closed === true || closed?.success === true) {
          // O processo pode ignorar WM_CLOSE. Mantém a sessão e deixe que o
          // monitoramento de processo limpe overlay e launcher quando sair.
          return { ok: true, forced: false, closeRequested: true };
        }
      } catch (_) {}
    }

    const pid = Number(record.gamePid || record.pid);
    if (pid > 0 && pid !== process.pid) {
      try {
        this.killProcess(pid);
        this.stop(id);
        return { ok: true, forced: true };
      } catch (error) {
        return { ok: false, error: error.message || 'Não foi possível encerrar o processo do jogo.' };
      }
    }

    return { ok: false, error: 'Não foi possível localizar o processo do jogo.' };
  }

  disposeAll() {
    for (const id of [...this.sessions.keys()]) this.stop(id);
  }
}

module.exports = { GameOverlayManager, handleToString };
