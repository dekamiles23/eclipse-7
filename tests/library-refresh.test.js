const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const scanner = require('../scanner');
const appState = require('../appState');

test('remoção e mudança de emuladores ficam disponíveis imediatamente', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-library-'));
  try {
    scanner.saveLibrary(dir, [
      { path: 'a.iso', type: 'rom' },
      { path: 'b.exe', type: 'exe' },
      { path: 'c.chd', type: 'rom' }
    ]);
    assert.equal(scanner.removeLibraryItem(dir, 'b.exe').ok, true);
    assert.equal(scanner.loadLibrary(dir).items.length, 2);
    const result = scanner.pruneLibraryToEmulatorSupport(dir, [{ supportedExtensions: ['chd'] }]);
    assert.equal(result.removed, 1);
    assert.deepEqual(scanner.loadLibrary(dir).items.map(i => i.path), ['c.chd']);
    const disk = JSON.parse(fs.readFileSync(path.join(dir, appState.FILENAME), 'utf8'));
    assert.deepEqual(disk.library.items.map(i => i.path), ['c.chd']);
  } finally {
    appState.saveNow(dir);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('jogos Steam preservam URI e nome sem duplicar caminhos antigos', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-steam-'));
  try {
    scanner.saveLibrary(dir, [
      { path: 'local.exe', type: 'exe' },
      { path: 'steam://run/123', type: 'steam', extension: '.steam', displayName: 'Jogo Steam', steamAppId: '123' },
      { path: 'steam:\\run\\123', type: 'steam', extension: '.steam' }
    ]);
    appState.saveNow(dir);
    const items = scanner.loadLibrary(dir).items;
    assert.equal(items.length, 2);
    assert.equal(items[1].path, 'steam://run/123');
    assert.equal(items[1].displayName, 'Jogo Steam');
    assert.equal(items[1].steamAppId, '123');
  } finally {
    appState.saveNow(dir);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('salvar emuladores e adicionar um jogo preserva a biblioteca de todas as origens', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-origins-'));
  try {
    scanner.saveLibrary(dir, [
      { path: 'ps2.iso', type: 'rom' },
      { path: 'steam://run/123', type: 'steam', extension: '.steam', displayName: 'Steam' }
    ]);
    require('../emulatorManager').saveEmulators(dir, []);
    assert.equal(scanner.patchLibraryItem(dir, 'local.exe', { type: 'exe', hidden: false }).ok, true);
    const disk = JSON.parse(fs.readFileSync(path.join(dir, appState.FILENAME), 'utf8'));
    assert.equal(disk.library.items.length, 3);
    assert.ok(disk.library.items.every(item => !item.hidden));
    assert.deepEqual(scanner.loadLibrary(dir).items.map(item => item.type), ['rom', 'steam', 'exe']);
  } finally {
    appState.saveNow(dir);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('escanear extensões cadastradas restaura jogos ocultos e salva novos', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-scan-'));
  const games = path.join(dir, 'games');
  const data = path.join(dir, 'data');
  try {
    fs.mkdirSync(games);
    const old = path.join(games, 'antigo.gba');
    fs.writeFileSync(old, '');
    fs.writeFileSync(path.join(games, 'novo.gba'), '');
    require('../emulatorManager').saveEmulators(data, [
      { id: 'gba', name: 'GBA', executablePath: 'emu.exe', supportedExtensions: ['gba'] }
    ]);
    scanner.saveLibrary(data, [{ path: old, type: 'rom', extension: '.gba', hidden: true }]);
    const result = scanner.scanAndMergeLibrary(data, games);
    assert.equal(result.added, 1);
    assert.equal(result.restored, 1);
    assert.equal(scanner.loadLibrary(data).items.length, 2);
    assert.ok(scanner.loadLibrary(data).items.every(item => !item.hidden && item.extension === '.gba'));
    assert.ok(JSON.parse(fs.readFileSync(path.join(data, appState.FILENAME))).library.items.every(item => !item.hidden));
  } finally {
    appState.saveNow(data);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
