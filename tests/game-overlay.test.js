'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { GameOverlayManager } = require('../gameOverlayManager');
const { parseWindows, selectGameWindow, processNamesMatch } = require('../win32Window');

class FakeWindow {
  constructor(options) {
    this.options = options;
    this.bounds = null;
    this.visible = false;
    this.closed = false;
    this.handlers = {};
    this.sent = [];
    this.webContents = {
      on: (event, callback) => { this.handlers[event] = callback; },
      send: (channel, payload) => this.sent.push({ channel, payload })
    };
    FakeWindow.instances.push(this);
  }

  getNativeWindowHandle() { return Buffer.from([1, 0, 0, 0, 0, 0, 0, 0]); }
  setIgnoreMouseEvents(...args) { this.ignoreMouseEvents = args; }
  setAlwaysOnTop() {}
  setMenu() {}
  on(event, callback) { this.handlers[event] = callback; }
  loadFile() {
    queueMicrotask(() => this.handlers['did-finish-load']?.());
    return Promise.resolve();
  }
  setBounds(bounds) { this.bounds = bounds; }
  showInactive() { this.visible = true; }
  show() { this.visible = true; }
  hide() { this.visible = false; }
  close() { this.closed = true; this.handlers.closed?.(); }
  destroy() { this.closed = true; }
  isDestroyed() { return this.closed; }
}
FakeWindow.instances = [];

function providerWith(windows) {
  return { listWindows: async () => windows };
}

function gameWindow(overrides = {}) {
  return {
    hwnd: '100', pid: 42, rootPid: 42, processName: 'game',
    visible: true, iconic: false, foreground: true, dpi: 96,
    rect: { x: 10, y: 20, width: 800, height: 600 },
    ...overrides
  };
}

test('seleciona a maior janela do PID e não usa ambiguidade por nome', () => {
  const windows = parseWindows(JSON.stringify([
    { Hwnd: 1, Pid: 42, Left: 0, Top: 0, Right: 100, Bottom: 100, ProcessName: 'game' },
    { Hwnd: 2, Pid: 42, Left: 0, Top: 0, Right: 800, Bottom: 600, ProcessName: 'game' },
    { Hwnd: 3, Pid: 99, Left: 0, Top: 0, Right: 1000, Bottom: 1000, ProcessName: 'other' }
  ]));
  assert.equal(selectGameWindow(windows, { pid: 42 }).hwnd, '2');
  assert.equal(selectGameWindow(windows, { pid: 42, excludeHandles: ['2'] }).hwnd, '1');
  assert.equal(selectGameWindow(windows, { pid: 123, processName: 'game' }), null);
});

test('parseWindows tolera caracteres de controle na saída do PowerShell', () => {
  const output = '[{"Hwnd":1,"Pid":42,"Left":0,"Top":0,"Right":800,"Bottom":600,"ProcessName":"game","Title":"Jogo' +
    String.fromCharCode(10) + 'com' + String.fromCharCode(9) + 'titulo"}]';
  const windows = parseWindows(output);
  assert.equal(windows.length, 1);
  assert.equal(windows[0].title, 'Jogo com titulo');
});

test('reconhece variantes de processo dos emuladores suportados', () => {
  const pairs = [
    ['duckstation-qt.exe', 'duckstation-sdl-x64-ReleaseLTCG.exe'],
    ['dolphin-emu.exe', 'DolphinQt.exe'],
    ['Project64.exe', 'Project64K-Nightly.exe'],
    ['redream.exe', 'redream'],
    ['PPSSPPWindows.exe', 'PPSSPPQt.exe']
  ];
  for (const [configured, actual] of pairs) {
    assert.equal(processNamesMatch(configured, actual), true, `${configured} <> ${actual}`);
  }
  assert.equal(processNamesMatch('duckstation.exe', 'dolphin.exe'), false);
});

test('wave oldTv aparece quando o jogo troca de PID durante a abertura', async t => {
  FakeWindow.instances = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: providerWith([gameWindow({ hwnd: '200', pid: 99, rootPid: 99 })]),
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  const record = manager.createSession({
    id: 13,
    pid: 42,
    processName: 'game',
    settings: { oldTv: true }
  });
  await new Promise(resolve => setTimeout(resolve, 60));

  assert.equal(record.visible, true);
  assert.equal(record.gamePid, 99);
  assert.ok(FakeWindow.instances.some(window => window.visible));
});

test('overlay cria, posiciona, suspende e fecha a sessão', async t => {
  FakeWindow.instances = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: providerWith([gameWindow()]),
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  const record = manager.createSession({
    id: 7,
    pid: 42,
    processName: 'game',
    settings: { frame: 'tv1', oldTv: false, intro: true },
    assets: { tv1: 'effects/tvmold.png' }
  });
  assert.ok(record);
  await new Promise(resolve => setTimeout(resolve, 50));

  assert.equal(FakeWindow.instances.length, 2);
  const window = FakeWindow.instances[0];
  const exitButton = FakeWindow.instances[1];
  assert.equal(window.visible, true);
  assert.deepEqual(window.bounds, { x: 10, y: 20, width: 800, height: 600 });
  assert.deepEqual(window.ignoreMouseEvents, [true, { forward: true }]);
  assert.equal(exitButton.ignoreMouseEvents, undefined);
  assert.ok(window.sent.some(event => event.payload.settings.intro === false));
  assert.equal(exitButton.visible, true);
  assert.deepEqual(exitButton.bounds, { x: 644, y: 564, width: 154, height: 44 });

  manager.setSuspended(true);
  assert.equal(window.visible, false);
  assert.equal(exitButton.visible, false);
  manager.setSuspended(false);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(window.visible, true);
  assert.equal(exitButton.visible, true);

  manager.stop(7);
  assert.equal(window.closed, true);
  assert.equal(exitButton.closed, true);
  assert.equal(manager.sessions.size, 0);
});

test('exitSession envia WM_CLOSE e mantém a sessão até o processo sair', async t => {
  FakeWindow.instances = [];
  const closeCalls = [];
  const killCalls = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: {
      listWindows: async () => [gameWindow()],
      closeWindow: async hwnd => { closeCalls.push(hwnd); return { success: true }; }
    },
    killProcess: pid => { killCalls.push(pid); },
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  manager.createSession({ id: 8, pid: 42, processName: 'game', settings: { frame: 'tv1' } });
  await new Promise(resolve => setTimeout(resolve, 50));
  const result = await manager.exitSession(8);

  assert.deepEqual(result, { ok: true, forced: false, closeRequested: true });
  assert.deepEqual(closeCalls, ['100']);
  assert.deepEqual(killCalls, []);
  assert.equal(manager.sessions.size, 1);
  assert.ok(FakeWindow.instances.every(window => !window.closed));
});

test('exitSession usa kill como fallback e limpa as duas janelas', async t => {
  FakeWindow.instances = [];
  const killCalls = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: {
      listWindows: async () => [gameWindow()],
      closeWindow: async () => false
    },
    killProcess: pid => { killCalls.push(pid); },
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  manager.createSession({ id: 9, pid: 42, processName: 'game', settings: { frame: 'tv1' } });
  await new Promise(resolve => setTimeout(resolve, 50));
  const result = await manager.exitSession(9);

  assert.deepEqual(result, { ok: true, forced: true });
  assert.deepEqual(killCalls, [42]);
  assert.equal(manager.sessions.size, 0);
  assert.ok(FakeWindow.instances.every(window => window.closed));
});

test('exitSession mantém a sessão quando o encerramento falha', async t => {
  FakeWindow.instances = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: {
      listWindows: async () => [gameWindow()],
      closeWindow: async () => { throw new Error('falha'); }
    },
    killProcess: () => { throw new Error('não foi possível matar'); },
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  manager.createSession({ id: 10, pid: 42, processName: 'game', settings: { frame: 'tv1' } });
  await new Promise(resolve => setTimeout(resolve, 50));
  const result = await manager.exitSession(10);

  assert.equal(result.ok, false);
  assert.match(result.error, /não foi possível matar/);
  assert.equal(manager.sessions.size, 1);
  assert.ok(FakeWindow.instances.every(window => !window.closed));
});

test('poll invalida o HWND antigo e não envia WM_CLOSE para outra janela', async t => {
  FakeWindow.instances = [];
  let windows = [gameWindow()];
  const closeCalls = [];
  const killCalls = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: {
      listWindows: async () => windows,
      closeWindow: async hwnd => { closeCalls.push(hwnd); return true; }
    },
    killProcess: pid => { killCalls.push(pid); },
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  manager.createSession({ id: 11, pid: 42, processName: 'game', settings: { frame: 'tv1' } });
  await new Promise(resolve => setTimeout(resolve, 60));
  const record = manager.sessions.get('11');
  assert.equal(record.hwnd, '100');

  windows = [];
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(record.hwnd, null);
  const result = await manager.exitSession(11);

  assert.equal(result.forced, true);
  assert.deepEqual(closeCalls, []);
  assert.deepEqual(killCalls, [42]);
});

test('overlay acompanha o PID real da janela após o launcher sair', async t => {
  FakeWindow.instances = [];
  let windows = [gameWindow()];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: providerWith(windows),
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  // O provider precisa ler a lista mutável a cada poll.
  manager.provider.listWindows = async () => windows;
  t.after(() => manager.disposeAll());

  const record = manager.createSession({
    id: 12,
    pid: 42,
    processName: 'game',
    settings: { frame: 'tv1' }
  });
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(record.gamePid, 42);

  windows = [gameWindow({ hwnd: '200', pid: 84, rootPid: 84 })];
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(record.gamePid, 84);
  assert.ok(record.pids.has(84));
  assert.equal(await manager.getActiveGamePid(12), 84);

  manager.detachPid(12, 42);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(record.visible, true);
  assert.equal(record.gamePid, 84);
});

test('converte bounds físicos usando DPI quando screen não está disponível', () => {
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: null,
    windowProvider: providerWith([])
  });
  assert.deepEqual(manager.toDip({ x: 20, y: 40, width: 800, height: 600 }, 192), {
    x: 10, y: 20, width: 400, height: 300
  });
});

test('Steam fallback usa AppID ou título exato sem escolher a janela do Steam', () => {
  const windows = parseWindows(JSON.stringify([
    { Hwnd: 10, Pid: 100, Left: 0, Top: 0, Right: 800, Bottom: 600, ProcessName: 'steam', Title: 'Counter-Strike 2' },
    { Hwnd: 11, Pid: 101, Left: 0, Top: 0, Right: 800, Bottom: 600, ProcessName: 'cs2', Title: 'Counter-Strike 2' },
    { Hwnd: 12, Pid: 102, Left: 0, Top: 0, Right: 800, Bottom: 600, ProcessName: 'steam_app_730', Title: 'Outro jogo' }
  ]));

  assert.equal(selectGameWindow(windows, { appId: '730' }).hwnd, '12');
  assert.equal(selectGameWindow(windows, { appId: '999', gameName: 'Counter-Strike 2' }).hwnd, '11');
  assert.equal(selectGameWindow(windows, { appId: '999', gameName: 'Título inexistente' }), null);
});

test('Steam sem PID aguarda a janela do jogo e mostra oldTv somente nela', async t => {
  FakeWindow.instances = [];
  let windows = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: { listWindows: async () => windows },
    processIsAlive: () => true,
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  const record = manager.createSession({
    id: 14,
    appId: '730',
    gameName: 'Counter-Strike 2',
    settings: { oldTv: true }
  });
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(record.visible, false);

  windows = [gameWindow({
    hwnd: '300', pid: 730, rootPid: 730, processName: 'cs2', title: 'Counter-Strike 2'
  })];
  await new Promise(resolve => setTimeout(resolve, 60));

  assert.equal(record.visible, true);
  assert.equal(record.gamePid, 730);
  const overlayWindow = FakeWindow.instances[0];
  assert.equal(overlayWindow.visible, true);
  assert.ok(overlayWindow.sent.some(event => event.payload.settings.oldTv === true));
});

test('Steam com AppID também usa processo e título para encontrar a janela', async t => {
  FakeWindow.instances = [];
  let windows = [];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: { listWindows: async () => windows },
    processIsAlive: () => true,
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  const record = manager.createSession({
    id: 18,
    appId: '730',
    processName: 'steam_app_730',
    gameName: 'Counter-Strike 2',
    discoverByProcess: true,
    settings: { oldTv: true }
  });
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(record.visible, false);

  windows = [gameWindow({
    hwnd: '600', pid: 730, rootPid: 730, processName: 'cs2', title: 'Counter-Strike 2 - Game'
  })];
  await new Promise(resolve => setTimeout(resolve, 60));

  assert.equal(record.visible, true);
  assert.equal(record.gamePid, 730);
  assert.ok(FakeWindow.instances[0].sent.some(event => event.payload.settings.oldTv === true));
});

test('PCSX2 com instância anterior descobre a janela do jogo pelo processo e título', async t => {
  FakeWindow.instances = [];
  const windows = [
    gameWindow({ hwnd: '400', pid: 100, rootPid: 100, processName: 'pcsx2.exe', title: 'PCSX2', foreground: false }),
    gameWindow({ hwnd: '401', pid: 200, rootPid: 200, processName: 'pcsx2-qt.exe', title: 'Meu Jogo - PCSX2', foreground: false })
  ];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: providerWith(windows),
    processIsAlive: () => true,
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  const record = manager.createSession({
    id: 16,
    processName: 'pcsx2.exe',
    gameName: 'Meu Jogo',
    discoverByProcess: true,
    settings: { frame: 'tv1', oldTv: true }
  });
  assert.equal(record.discovery, false);
  assert.equal(manager.enableDiscovery(16), true);
  await new Promise(resolve => setTimeout(resolve, 70));

  assert.equal(record.visible, true);
  assert.equal(record.gamePid, 200);
  assert.ok(FakeWindow.instances[0].sent.some(event =>
    event.payload.settings.frame === 'tv1' && event.payload.settings.oldTv === true
  ));
});

test('PCSX2 troca para a nova janela quando o PID antigo continua aberto', async t => {
  FakeWindow.instances = [];
  const windows = [
    gameWindow({ hwnd: '500', pid: 100, rootPid: 100, processName: 'pcsx2.exe', title: 'PCSX2', foreground: false }),
    gameWindow({ hwnd: '501', pid: 200, rootPid: 200, processName: 'pcsx2-qt.exe', title: 'Meu Jogo - PCSX2', foreground: false })
  ];
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: providerWith(windows),
    processIsAlive: () => true,
    pollIntervalMs: 10,
    acquisitionTimeoutMs: 1000
  });
  t.after(() => manager.disposeAll());

  const record = manager.createSession({
    id: 17,
    pid: 100,
    processName: 'pcsx2.exe',
    gameName: 'Meu Jogo',
    discoverByProcess: true,
    settings: { oldTv: true }
  });
  await new Promise(resolve => setTimeout(resolve, 70));

  assert.equal(record.gamePid, 200);
  assert.equal(record.visible, true);
  assert.ok(record.pids.has(200));
});

test('descoberta Steam sem janela expira e executa a limpeza', async t => {
  FakeWindow.instances = [];
  let timeouts = 0;
  const manager = new GameOverlayManager({
    BrowserWindow: FakeWindow,
    screen: { screenToDipRect: (_window, rect) => rect },
    windowProvider: providerWith([]),
    processIsAlive: () => true,
    pollIntervalMs: 5,
    acquisitionTimeoutMs: 20
  });
  t.after(() => manager.disposeAll());

  manager.createSession({
    id: 15,
    appId: '730',
    gameName: 'Jogo que não abriu',
    settings: { frame: 'tv1' },
    onTimeout: () => { timeouts++; }
  });
  await new Promise(resolve => setTimeout(resolve, 70));

  assert.equal(timeouts, 1);
  assert.equal(manager.hasSession(15), false);
});
