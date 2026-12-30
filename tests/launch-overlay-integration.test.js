'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const steamUri = require('../steamUri');

function createHarness(options = {}) {
  const handlers = new Map();
  const events = [];
  const overlayCalls = [];
  const steamCalls = [];
  const processes = [];
  const dialogCalls = [];
  const dialogOwners = [];
  const dialogResponse = options.dialogResponse ?? 1;
  const intervals = [];
  const alivePids = options.alivePids || new Set();
  let currentTime = options.now ?? Date.now();
  let nextPid = 100;
  const RealDate = Date;
  class MockDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [currentTime])); }
    static now() { return currentTime; }
  }
  const processMock = Object.create(process);
  processMock.kill = (target, signal) => {
    if (signal === 0 && !alivePids.has(Number(target))) {
      const error = new Error(`PID ${target} não existe`);
      error.code = 'ESRCH';
      throw error;
    }
    return true;
  };

  const ipcMain = { handle: (channel, callback) => handlers.set(channel, callback), on() {} };
  const app = {
    isPackaged: false,
    whenReady: () => ({ then() {} }),
    on() {},
    getPath: () => 'C:/tmp'
  };
  const generic = new Proxy(function () {}, {
    get: (_target, property) => property === 'then' ? undefined : generic,
    apply: () => generic,
    construct: () => generic
  });
  const state = { gameData: {}, gameStats: {} };

  class FakeOverlayManager {
    constructor() { this.sessions = new Map(); }
    createSession(details) {
      const record = { ...details, pids: new Set() };
      this.sessions.set(String(details.id), record);
      overlayCalls.push(['create', details]);
      return record;
    }
    attachPid(id, pid, processName) {
      const record = this.sessions.get(String(id));
      if (!record) return false;
      record.pid = pid;
      record.pids.add(pid);
      overlayCalls.push(['attach', String(id), pid, processName]);
      return true;
    }
    enableDiscovery(id) {
      const record = this.sessions.get(String(id));
      if (!record) return false;
      record.discovery = true;
      overlayCalls.push(['discover', String(id)]);
      return true;
    }
    detachPid(id, pid) {
      const record = this.sessions.get(String(id));
      if (!record) return 0;
      record.pids.delete(Number(pid));
      overlayCalls.push(['detach', String(id), Number(pid)]);
      return record.pids.size;
    }
    stop(id) {
      overlayCalls.push(['stop', String(id)]);
      this.sessions.delete(String(id));
    }
    hasSession(id) {
      return this.sessions.has(String(id));
    }
    async getActiveGamePid(id) {
      if (typeof this.activeGamePid === 'function') return this.activeGamePid(id);
      return this.activeGamePid ?? null;
    }
    getExitButtonWindow() {
      return this.exitButtonOwner || null;
    }
    async exitSession(id) {
      const key = String(id);
      overlayCalls.push(['exit', key]);
      if (!this.sessions.has(key)) return { ok: false, error: 'Sessão não encontrada.' };
      if (options.exitForced === false) {
        return { ok: true, forced: false, closeRequested: true };
      }
      this.stop(key);
      return { ok: true, forced: true };
    }
    setSuspended() {}
    setLauncherHandle() {}
    disposeAll() { this.sessions.clear(); }
  }

  function makeProcess(kind, file, args, options) {
    const handlers = {};
    const process = {
      kind, file, args, options, pid: ++nextPid,
      unref() {},
      once(event, callback) { handlers[event] = callback; },
      on(event, callback) { handlers[event] = callback; },
      emit(event, ...args) { handlers[event]?.(...args); }
    };
    processes.push(process);
    return process;
  }

  const mocks = {
    electron: {
      app,
      BrowserWindow: function () {},
      ipcMain,
      dialog: {
        showMessageBox: async (ownerOrOptions, maybeOptions) => {
          const message = maybeOptions || ownerOrOptions;
          dialogCalls.push(message);
          dialogOwners.push(maybeOptions ? ownerOrOptions : null);
          return { response: dialogResponse };
        }
      },
      shell: {},
      screen: {}
    },
    'electron-updater': { autoUpdater: generic },
    './discordRPC': generic,
    './appState': {
      ensureLoaded: () => state,
      saveNow() {},
      getPayloadForSync: () => ({ rendererStorage: {} })
    },
    './emulatorManager': {
      loadEmulators: () => ({ emulators: options.emulators || [] }),
      isPcsx2Emulator: require('../emulatorManager').isPcsx2Emulator
    },
    './scanner': { loadLibrary: () => ({ items: [] }) },
    './launcherManager': {
      launchItem: async item => {
        events.push(['launch', item]);
        return item.type === 'steam' ? null : (options.launchPid === undefined ? 123 : options.launchPid);
      }
    },
    './effectsSettings': {
      DEFAULT_SETTINGS: { frame: 'none', intro: false, oldTv: false },
      loadSettings: () => ({ frame: 'tv1', intro: false, oldTv: options.oldTv === true })
    },
    './profileManager': { getActiveProfileDataPath: () => 'C:/tmp/profile' },
    './steamService': { detectSteamPath: () => options.steamPath === undefined ? 'C:/Steam' : options.steamPath },
    './steamSessionMonitor': {
      monitorSteamSession: (...args) => {
        steamCalls.push(args);
        return () => args[4]?.();
      }
    },
    './gameStats': {
      generateGameId: String,
      addOrUpdateGame() {}, startPlaytime() {}, stopPlaytime() {}
    },
    './gameOverlayManager': { GameOverlayManager: FakeOverlayManager },
    './steamUri': steamUri,
    './platformSupport': require('../platformSupport'),
    fs: { ...fs, existsSync: () => true },
    child_process: {
      spawn: (file, args, options) => makeProcess('spawn', file, args, options),
      execFile: (file, args, options, callback) => {
        const process = makeProcess('execFile', file, args, options);
        process.callback = callback;
        return process;
      }
    }
  };

  const context = {
    require(id) {
      if (id === 'fs') return mocks.fs;
      if (id === 'path') return path;
      if (id === 'url') return require('url');
      if (id === 'child_process') return mocks.child_process;
      return mocks[id] || generic;
    },
    __dirname: process.cwd(),
    console: { log() {}, warn() {}, error() {} },
    Buffer,
    btoa: value => Buffer.from(String(value)).toString('base64'),
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: (callback, ms) => {
      const handle = { callback, ms, cleared: false };
      intervals.push(handle);
      return handle;
    },
    clearInterval: handle => { if (handle) handle.cleared = true; },
    process: processMock,
    Date: MockDate,
    URL,
    URLSearchParams
  };
  vm.createContext(context);
  let source = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  source += '\n;globalThis.__harness={registerExtensionsIpc,registerEffectsIpc,setWin(value){win=value},getSessions(){return [...launcherGameSessions]},restore:restoreLauncherIfNoGames,overlay:gameOverlayManager,activeProcesses,startProcessMonitor};';
  vm.runInContext(source, context, { filename: 'main.js' });
  context.__harness.registerExtensionsIpc();
  context.__harness.registerEffectsIpc();

  let minimized = false;
  const win = {
    isDestroyed: () => false,
    isMinimized: () => minimized,
    minimize() { minimized = true; events.push(['minimize']); },
    restore() { minimized = false; events.push(['restore']); },
    focus() { events.push(['focus']); },
    getNativeWindowHandle: () => Buffer.from([1, 0, 0, 0]),
    webContents: {
      executeJavaScript: async () => true,
      send: (channel, payload) => events.push([channel, payload])
    }
  };
  context.__harness.setWin(win);

  return {
    context,
    handlers,
    events,
    overlayCalls,
    steamCalls,
    processes,
    dialogCalls,
    dialogOwners,
    intervals,
    alivePids,
    advanceTime(ms) { currentTime += ms; }
  };
}

test('EXE registra overlay após o launch e limpa na sessão', async () => {
  const harness = createHarness();
  const result = await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/game.exe', type: 'exe', displayName: 'Game'
  });
  assert.equal(result.ok, true);
  assert.equal(result.pid, 123);
  assert.ok(harness.overlayCalls.some(call => call[0] === 'attach' && call[2] === 123));
  assert.ok(harness.events.findIndex(event => event[0] === 'launch') < harness.events.findIndex(event => event[0] === 'minimize'));
  assert.equal(harness.events.some(event => event[0] === 'game:effects-start'), false);

  const session = harness.context.__harness.getSessions()[0];
  harness.context.__harness.restore(session);
  assert.equal(harness.context.__harness.overlay.sessions.size, 0);
});

test('Steam usa AppID corrigido e recebe PID tardio do log', async () => {
  const harness = createHarness();
  const bs = String.fromCharCode(92);
  const result = await harness.handlers.get('ext:launch-item')({}, {
    path: `.${bs}steam:${bs}run${bs}730`, type: 'steam', displayName: 'Counter-Strike 2'
  });
  assert.equal(result.ok, true);
  assert.equal(harness.steamCalls.length, 1);
  assert.equal(harness.steamCalls[0][1], '730');
  assert.equal(harness.events.find(event => event[0] === 'launch')[1].path, 'steam://run/730');

  const onStart = harness.steamCalls[0][2];
  const onProcessEnd = harness.steamCalls[0][5];
  const onStop = harness.steamCalls[0][4];
  onStart({ pid: 456 });
  assert.ok(harness.overlayCalls.some(call => call[0] === 'attach' && call[2] === 456));
  onProcessEnd({ pid: 456 });
  assert.ok(harness.overlayCalls.some(call => call[0] === 'detach' && call[2] === 456));
  onStop();
  assert.equal(harness.context.__harness.overlay.sessions.size, 0);
});

test('botão de sair respeita cancelamento sem fechar o jogo', async () => {
  const harness = createHarness({ dialogResponse: 0 });
  await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/game.exe', type: 'exe', displayName: 'Game'
  });
  const session = harness.context.__harness.getSessions()[0];

  const result = await harness.handlers.get('game-exit:request')({}, session.id);

  assert.equal(result.ok, false);
  assert.equal(result.canceled, true);
  assert.equal(harness.dialogCalls.length, 1);
  assert.equal(harness.dialogCalls[0].message, 'Deseja realmente sair do jogo?');
  assert.equal(harness.context.__harness.overlay.sessions.size, 1);
  assert.equal(harness.overlayCalls.some(call => call[0] === 'exit'), false);
});

test('confirmação usa a janela always-on-top do botão como dona do diálogo', async () => {
  const harness = createHarness({ dialogResponse: 0 });
  await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/game.exe', type: 'exe', displayName: 'Game'
  });
  const session = harness.context.__harness.getSessions()[0];
  const owner = { name: 'exit-button' };
  harness.context.__harness.overlay.exitButtonOwner = owner;

  await harness.handlers.get('game-exit:request')({}, session.id);

  assert.equal(harness.dialogOwners[0], owner);
  assert.equal(harness.dialogCalls[0].title, 'Sair do jogo');
});

test('confirmação de WM_CLOSE não restaura o launcher antes do processo sair', async () => {
  const harness = createHarness({ dialogResponse: 1, exitForced: false });
  await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/game.exe', type: 'exe', displayName: 'Game'
  });
  const session = harness.context.__harness.getSessions()[0];

  const result = await harness.handlers.get('game-exit:request')({}, session.id);

  assert.equal(result.ok, true);
  assert.equal(result.closeRequested, true);
  assert.equal(harness.context.__harness.overlay.sessions.size, 1);
  assert.equal(harness.events.some(event => event[0] === 'restore'), false);
  assert.equal(harness.overlayCalls.some(call => call[0] === 'exit'), true);
});

test('confirmação do fallback forçado encerra a sessão do overlay', async () => {
  const harness = createHarness({ dialogResponse: 1, exitForced: true });
  await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/game.exe', type: 'exe', displayName: 'Game'
  });
  const session = harness.context.__harness.getSessions()[0];

  const result = await harness.handlers.get('game-exit:request')({}, session.id);

  assert.equal(result.ok, true);
  assert.equal(result.forced, true);
  assert.equal(harness.context.__harness.overlay.sessions.size, 0);
  assert.equal(harness.overlayCalls.some(call => call[0] === 'exit'), true);
});

test('monitor acompanha o PID real sem encerrar a overlay prematuramente', async () => {
  const alivePids = new Set([123]);
  const harness = createHarness({ alivePids, now: 1000000 });
  await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/game.exe', type: 'exe', displayName: 'Game'
  });
  const session = harness.context.__harness.getSessions()[0];
  const overlay = harness.context.__harness.overlay;
  const monitor = harness.intervals.find(item => item.ms === 3000);
  assert.ok(monitor);

  // Uma falha transitória do Win32 não pode encerrar a sessão.
  overlay.activeGamePid = () => { throw new Error('Win32 temporariamente indisponível'); };
  alivePids.delete(123);
  await monitor.callback();
  assert.equal(overlay.sessions.size, 1);

  // O launcher sai e a janela real passa a pertencer a outro PID.
  overlay.activeGamePid = 456;
  alivePids.add(456);
  await monitor.callback();
  assert.equal(overlay.sessions.get(String(session.id)).pid, 456);
  assert.equal(harness.context.__harness.activeProcesses.size, 1);

  // Sem janela e sem processo, o cleanup acontece somente depois do grace.
  overlay.activeGamePid = null;
  alivePids.clear();
  await monitor.callback();
  assert.equal(overlay.sessions.size, 1);
  harness.advanceTime(7000);
  await monitor.callback();
  assert.equal(overlay.sessions.size, 0);
  assert.equal(harness.context.__harness.activeProcesses.size, 0);
});

test('PCSX2 e open-pcsx2 associam a overlay ao PID e limpam no encerramento', async () => {
  const first = createHarness();
  const pcsxResult = await first.handlers.get('pcsx2:launch')({}, 'C:/games/game.iso');
  assert.equal(pcsxResult.ok, true, JSON.stringify(pcsxResult));
  const spawned = first.processes.find(process => process.kind === 'spawn');
  assert.ok(spawned);
  assert.equal(spawned.options.windowsHide, false);
  assert.deepEqual(Array.from(spawned.args), ['C:/games/game.iso']);
  assert.ok(first.overlayCalls.some(call => call[0] === 'attach' && call[2] === spawned.pid));
  spawned.emit('error');
  assert.equal(first.context.__harness.overlay.sessions.size, 0);

  const second = createHarness();
  const openResult = await second.handlers.get('open-pcsx2')({}, 'C:/games/game.iso');
  assert.equal(openResult.ok, true);
  const openProcess = second.processes.find(process => process.kind === 'spawn');
  assert.ok(openProcess);
  assert.equal(openProcess.options.windowsHide, false);
  assert.deepEqual(Array.from(openProcess.args), ['C:/games/game.iso']);
  assert.ok(second.overlayCalls.some(call => call[0] === 'attach' && call[2] === openProcess.pid));

  const session = second.context.__harness.getSessions()[0];
  const monitor = second.intervals.find(item => item.ms === 3000);
  openProcess.emit('exit');
  assert.equal(second.context.__harness.overlay.sessions.size, 1);

  second.alivePids.add(456);
  second.context.__harness.overlay.activeGamePid = 456;
  await monitor.callback();
  assert.equal(second.context.__harness.overlay.sessions.get(String(session.id)).pid, 456);
  assert.equal(second.context.__harness.overlay.sessions.size, 1);

  openProcess.emit('error');
  assert.equal(second.context.__harness.overlay.sessions.size, 0);
});

test('Steam sem log mantém a sessão para descobrir a janela do jogo', async () => {
  const harness = createHarness({ steamPath: null });
  const result = await harness.handlers.get('ext:launch-item')({}, {
    path: 'steam://run/730', type: 'steam', displayName: 'Counter-Strike 2'
  });

  assert.equal(result.ok, true);
  assert.equal(harness.steamCalls.length, 0);
  assert.equal(harness.context.__harness.overlay.sessions.size, 1);
  assert.equal(harness.overlayCalls.some(call => call[0] === 'stop'), false);
  const created = harness.overlayCalls.find(call => call[0] === 'create');
  assert.equal(created[1].appId, '730');
  assert.equal(created[1].gameName, 'Counter-Strike 2');
  assert.equal(harness.events.some(event => event[0] === 'game:effects-start'), false);
});

test('arquivo .steam com tipo exe mantém AppID, monitor e oldTv na overlay', async () => {
  const harness = createHarness({ oldTv: true });
  const result = await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/730.steam', type: 'exe', displayName: 'Counter-Strike 2'
  });

  assert.equal(result.ok, true);
  assert.equal(harness.steamCalls.length, 1);
  assert.equal(harness.steamCalls[0][1], '730');
  assert.equal(harness.events.find(event => event[0] === 'launch')[1].type, 'steam');

  const created = harness.overlayCalls.find(call => call[0] === 'create');
  assert.equal(created[1].appId, '730');
  assert.equal(created[1].processName, 'steam_app_730');
  assert.equal(created[1].discoverByProcess, true);
  assert.equal(created[1].settings.oldTv, true);
});

test('Steam sem AppID ativa a descoberta por processo e título', async () => {
  const harness = createHarness({ oldTv: true });
  const result = await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/jogo.steam', type: 'exe', displayName: 'Jogo Steam'
  });

  assert.equal(result.ok, true);
  const created = harness.overlayCalls.find(call => call[0] === 'create');
  assert.equal(created[1].appId, null);
  assert.equal(created[1].discoverByProcess, true);
  assert.ok(harness.overlayCalls.some(call => call[0] === 'discover'));
  assert.equal(harness.context.__harness.overlay.sessions.size, 1);
});

test('handlers PCSX2 usam o executável configurado mesmo com nome PS2', async () => {
  const executable = 'C:/Custom/PCSX2/pcsx2.exe';
  const emulators = [{
    id: 'ps2-local', name: 'PlayStation 2', executablePath: executable, supportedExtensions: ['.iso']
  }];

  const first = createHarness({ emulators });
  const pcsxResult = await first.handlers.get('pcsx2:launch')({}, 'C:/games/game.iso');
  assert.equal(pcsxResult.ok, true);
  const spawned = first.processes.find(process => process.kind === 'spawn');
  assert.equal(spawned.file, path.normalize(executable));

  const second = createHarness({ emulators });
  const openResult = await second.handlers.get('open-pcsx2')({}, 'C:/games/game.iso');
  assert.equal(openResult.ok, true);
  const openProcess = second.processes.find(process => process.kind === 'spawn');
  assert.equal(openProcess.file, path.normalize(executable));
});

test('DuckStation, Dolphin, Project64, Redream e PPSSPP associam o overlay ao PID', async () => {
  const cases = [
    { id: 'duckstation', name: 'DuckStation', executablePath: 'C:/Emulators/DuckStation/duckstation-qt.exe', extension: '.bin', gamePath: 'C:/games/game.bin' },
    { id: 'dolphin', name: 'Dolphin', executablePath: 'C:/Emulators/Dolphin/Dolphin.exe', extension: '.iso', gamePath: 'C:/games/game.iso' },
    { id: 'dolphin', name: 'Dolphin', executablePath: 'C:/Emulators/Dolphin/Dolphin.exe', extension: '.rvz', gamePath: 'C:/games/game.rvz' },
    { id: 'project64', name: 'Project64', executablePath: 'C:/Emulators/Project64/Project64.exe', extension: '.z64', gamePath: 'C:/games/game.z64' },
    { id: 'redream', name: 'Redream', executablePath: 'C:/Emulators/Redream/redream.exe', extension: '.iso', gamePath: 'C:/games/game.iso' },
    { id: 'ppsspp', name: 'PPSSPP', executablePath: 'C:/Emulators/PPSSPP/PPSSPPWindows.exe', extension: '.iso', gamePath: 'C:/games/game.iso' }
  ];

  for (const item of cases) {
    const emulators = [{
      id: item.id, name: item.name, executablePath: item.executablePath,
      supportedExtensions: [item.extension]
    }];
    const harness = createHarness({ emulators });
    const result = await harness.handlers.get('ext:launch-item')({}, {
      path: item.gamePath, type: 'rom', emulatorId: item.id, displayName: item.name
    });

    assert.equal(result.ok, true, item.name);
    assert.ok(
      harness.overlayCalls.some(call =>
        call[0] === 'attach' && call[2] === 123 && call[3] === path.basename(item.executablePath)
      ),
      item.name
    );
  }
});

test('PCSX2 sem PID preserva o overlay e ativa a descoberta da janela', async () => {
  const emulators = [{
    id: 'ps2', name: 'PCSX2', executablePath: 'C:/Emulators/PCSX2/pcsx2.exe', supportedExtensions: ['.iso']
  }];
  const harness = createHarness({ emulators, launchPid: null });
  const result = await harness.handlers.get('ext:launch-item')({}, {
    path: 'C:/games/game.iso', type: 'rom', emulatorId: 'ps2', displayName: 'Meu Jogo'
  });

  assert.equal(result.ok, true);
  assert.equal(result.pid, null);
  assert.equal(harness.context.__harness.overlay.sessions.size, 1);
  assert.ok(harness.overlayCalls.some(call => call[0] === 'discover'));
  assert.equal(harness.overlayCalls.some(call => call[0] === 'stop'), false);
  const created = harness.overlayCalls.find(call => call[0] === 'create');
  assert.equal(created[1].discoverByProcess, true);
  assert.equal(created[1].gameName, 'Meu Jogo');
});
