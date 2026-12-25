const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const appState = require('../appState');
const gameStats = require('../gameStats');

test('estatísticas e biblioteca sobrevivem ao reinício', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-test-'));
  try {
    appState.setLibraryItems(dir, [{ path: 'jogo.exe', type: 'exe' }]);
    gameStats.addOrUpdateGame(dir, { gameId: 'jogo', caminhoExe: 'jogo.exe' });
    const now = Date.now;
    try {
      Date.now = () => 1000;
      gameStats.startPlaytime(dir, 'jogo', 123);
      Date.now = () => 31000;
      assert.equal(gameStats.stopPlaytime(dir, 'jogo'), 0.5);
    } finally {
      Date.now = now;
    }
    appState.saveNow(dir);
    const output = execFileSync(process.execPath, ['-e',
      'const s=require("./appState").ensureLoaded(process.argv[1]); console.log(JSON.stringify(s));',
      dir
    ], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
    const state = JSON.parse(output);
    assert.equal(state.library.items.length, 1);
    assert.equal(state.gameStats.jogo.tempoJogado, 0.5);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sessões de perfis diferentes são independentes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-test-'));
  const first = path.join(dir, 'first');
  const second = path.join(dir, 'second');
  try {
    for (const profile of [first, second]) {
      gameStats.addOrUpdateGame(profile, { gameId: 'jogo', caminhoExe: 'jogo.exe' });
      gameStats.startPlaytime(profile, 'jogo', 123);
    }
    gameStats.stopPlaytime(first, 'jogo');
    gameStats.stopPlaytime(second, 'jogo');
    appState.saveNow(first);
    appState.saveNow(second);
    assert.equal(gameStats.stopPlaytime(second, 'jogo'), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
