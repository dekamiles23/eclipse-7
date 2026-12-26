'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const steamUri = require('../steamUri');

function loadManager({ openExternal, spawn, emulators = [], execFile: execFileMock, platform = 'win32', env = {} }) {
  const module = { exports: {} };
  const pathModule = platform === 'linux' ? path.posix : path;
  const context = {
    module,
    exports: module.exports,
    require(id) {
      if (id === 'path') return pathModule;
      if (id === 'fs') return { ...fs, existsSync: () => true };
      if (id === 'child_process') return { execFile: execFileMock || (() => {}), spawn };
      if (id === 'electron') return { shell: { openExternal } };
      if (id === './discordRPC') return { setGamePresence() {}, setLauncherPresence() {} };
      if (id === './emulatorManager') return {
        findEmulatorsForExtension: () => emulators,
        isPcsx2Emulator: require('../emulatorManager').isPcsx2Emulator
      };
      if (id === './steamService') return { detectSteamPath: () => platform === 'linux' ? '/home/user/.local/share/Steam' : 'C:/Steam' };
      if (id === './steamUri') return steamUri;
      if (id === './platformSupport') return require('../platformSupport');
      return {};
    },
    console: { log() {}, warn() {}, error() {} },
    process: { ...process, platform, env: { ...process.env, ...env } },
    Buffer,
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'launcherManager.js'), 'utf8'), context, {
    filename: 'launcherManager.js'
  });
  return module.exports;
}

function fakeSpawn(calls) {
  return (file, args, options) => {
    calls.push({ file, args, options });
    const child = new EventEmitter();
    child.pid = 4242;
    child.unref = () => {};
    queueMicrotask(() => child.emit('spawn'));
    return child;
  };
}

function fakeExecFile(calls) {
  return (file, args) => {
    calls.push({ file, args });
    const child = new EventEmitter();
    child.pid = 4243;
    child.unref = () => {};
    return child;
  };
}

test('usa steam.exe -applaunch quando o protocolo Steam falha', async () => {
  const externalCalls = [];
  const spawnCalls = [];
  const manager = loadManager({
    openExternal: async uri => {
      externalCalls.push(uri);
      throw new Error('protocolo ausente');
    },
    spawn: fakeSpawn(spawnCalls)
  });

  const result = await manager.launchItem({ path: 'steam://run/730', type: 'steam' }, []);
  assert.equal(result, null);
  assert.deepEqual(externalCalls, ['steam://rungameid/730']);
  assert.equal(spawnCalls.length, 1);
  assert.equal(spawnCalls[0].file, path.join('C:/Steam', 'steam.exe'));
  assert.deepEqual(Array.from(spawnCalls[0].args), ['-applaunch', '730']);
});

test('não usa fallback quando o protocolo Steam funciona', async () => {
  const spawnCalls = [];
  const manager = loadManager({
    openExternal: async () => {},
    spawn: fakeSpawn(spawnCalls)
  });

  await manager.launchItem({ path: 'steam://run/730', type: 'steam' }, []);
  assert.equal(spawnCalls.length, 0);
});

test('PCSX2 cadastrado como PS2 usa o executável configurado e abre a ISO diretamente', async () => {
  const spawnCalls = [];
  const emulators = [{
    id: 'ps2-local',
    name: 'PlayStation 2',
    executablePath: 'C:/Emulators/PCSX2/pcsx2.exe',
    supportedExtensions: ['.iso']
  }];
  const manager = loadManager({
    openExternal: async () => {},
    spawn: fakeSpawn(spawnCalls),
    emulators
  });

  const pid = await manager.launchItem({ path: 'C:/games/game.iso', type: 'rom' }, emulators);
  manager.resetGamePresence();

  assert.equal(pid, 4242);
  assert.equal(spawnCalls.length, 1);
  assert.equal(spawnCalls[0].file, path.normalize(emulators[0].executablePath));
  assert.equal(spawnCalls[0].options.windowsHide, false);
  assert.deepEqual(Array.from(spawnCalls[0].args), [path.normalize('C:/games/game.iso')]);
});

test('DuckStation, Dolphin, Project64, Redream e PPSSPP recebem os argumentos corretos', async () => {
  const cases = [
    { name: 'DuckStation', executablePath: 'C:/Emulators/DuckStation/duckstation-qt.exe', extension: '.iso', gamePath: 'C:/games/game.iso', prefix: ['-run'] },
    { name: 'Dolphin', executablePath: 'C:/Emulators/Dolphin/Dolphin.exe', extension: '.iso', gamePath: 'C:/games/game.iso', prefix: ['-e'] },
    { name: 'Project64', executablePath: 'C:/Emulators/Project64/Project64.exe', extension: '.n64', gamePath: 'C:/games/game.n64', prefix: [] },
    { name: 'Redream', executablePath: 'C:/Emulators/Redream/redream.exe', extension: '.iso', gamePath: 'C:/games/game.iso', prefix: [] },
    { name: 'PPSSPP', executablePath: 'C:/Emulators/PPSSPP/PPSSPPWindows.exe', extension: '.iso', gamePath: 'C:/games/game.iso', prefix: [] }
  ];

  for (const item of cases) {
    const execCalls = [];
    const emulators = [{
      id: item.name.toLowerCase(), name: item.name, executablePath: item.executablePath,
      supportedExtensions: [item.extension]
    }];
    const manager = loadManager({
      openExternal: async () => {}, spawn: fakeSpawn([]), execFile: fakeExecFile(execCalls), emulators
    });

    const pid = await manager.launchItem({ path: item.gamePath, type: 'rom' }, emulators);
    manager.resetGamePresence();

    assert.equal(pid, 4243, item.name);
    assert.equal(execCalls.length, 1, item.name);
    assert.equal(execCalls[0].file, path.normalize(item.executablePath), item.name);
    assert.deepEqual(
      Array.from(execCalls[0].args),
      [...item.prefix, path.normalize(item.gamePath)],
      item.name
    );
  }
});

test('usa o executável nativo da Steam no Linux quando o protocolo falha', async () => {
  const spawnCalls = [];
  const manager = loadManager({
    platform: 'linux',
    env: { STEAM_EXECUTABLE: '/usr/bin/steam' },
    openExternal: async () => { throw new Error('protocolo ausente'); },
    spawn: fakeSpawn(spawnCalls)
  });

  await manager.launchItem({ path: 'steam://run/730', type: 'steam' }, []);
  assert.equal(spawnCalls.length, 1);
  assert.equal(spawnCalls[0].file, '/usr/bin/steam');
  assert.deepEqual(Array.from(spawnCalls[0].args), ['-applaunch', '730']);
  assert.equal(spawnCalls[0].options.windowsHide, undefined);
});

test('abre um AppImage nativo no Linux sem exigir emulador', async () => {
  const execCalls = [];
  const manager = loadManager({
    platform: 'linux',
    openExternal: async () => {},
    spawn: fakeSpawn([]),
    execFile: fakeExecFile(execCalls)
  });

  const pid = await manager.launchItem({ path: '/home/user/game.AppImage', type: 'rom' }, []);
  manager.resetGamePresence();

  assert.equal(pid, 4243);
  assert.equal(execCalls.length, 1);
  assert.equal(execCalls[0].file, '/home/user/game.AppImage');
  assert.deepEqual(Array.from(execCalls[0].args), []);
});
