'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  isProcessRunning,
  isDirectExecutable,
  isLinuxExecutableFile,
  executableExtensions,
  resolveSteamExecutable,
  pcsx2ExecutableCandidates
} = require('../platformSupport');

test('verifica processos sem depender de tasklist ou ps', () => {
  assert.equal(isProcessRunning(process.pid), true);
  assert.equal(isProcessRunning(-1), false);
  assert.equal(isProcessRunning('inválido'), false);
});

test('resolve executáveis nativos e caminhos de PCSX2 por plataforma', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse7-platform-'));
  try {
    const steamSh = path.join(tempRoot, 'steam.sh');
    fs.writeFileSync(steamSh, '#!/bin/sh\n');

    assert.equal(resolveSteamExecutable(tempRoot, 'linux', {}), steamSh);
    assert.equal(resolveSteamExecutable(null, 'linux', { STEAM_EXECUTABLE: '/custom/steam' }), '/custom/steam');
    assert.equal(resolveSteamExecutable(null, 'linux', {}), 'steam');
    assert.equal(
      resolveSteamExecutable('C:/Steam', 'win32', {}),
      path.join('C:/Steam', 'steam.exe')
    );

    const linuxPcsx2 = pcsx2ExecutableCandidates('/home/user', 'linux', {});
    assert.ok(linuxPcsx2.includes('/usr/bin/pcsx2'));
    assert.ok(linuxPcsx2.includes(path.join('/home/user', '.local', 'bin', 'pcsx2-qt')));
    const windowsPcsx2 = pcsx2ExecutableCandidates('C:/Documents', 'win32', {});
    assert.ok(windowsPcsx2.includes(path.join('C:/Documents', 'PCSX2', 'pcsx2.exe')));

    assert.equal(isDirectExecutable({ type: 'rom' }, '/games/game.AppImage', 'linux'), true);
    assert.equal(isDirectExecutable({ type: 'rom' }, '/games/game.ELF', 'linux'), true);
    assert.equal(isDirectExecutable({ type: 'rom' }, '/games/game.iso', 'linux'), false);
    assert.equal(isDirectExecutable({ type: 'exe' }, 'C:/games/game.exe', 'win32'), true);
    assert.ok(executableExtensions('linux').includes('appimage'));
    assert.ok(executableExtensions('linux').includes('elf'));

    const originalStatSync = fs.statSync;
    try {
      fs.statSync = () => ({ isFile: () => true, mode: 0o755 });
      assert.equal(isLinuxExecutableFile('/fake/game', 'linux'), true);
      fs.statSync = () => ({ isFile: () => true, mode: 0o644 });
      assert.equal(isLinuxExecutableFile('/fake/game', 'linux'), false);
    } finally {
      fs.statSync = originalStatSync;
    }
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
