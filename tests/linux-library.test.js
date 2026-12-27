'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const scanner = require('../scanner');

test('classifica AppImage e executável sem extensão como itens nativos no Linux', () => {
  const appImage = scanner.classifyFile('.appimage', new Set(), '/games/game.AppImage', 'linux');
  assert.equal(appImage.type, 'exe');
  assert.equal(appImage.extension, '.appimage');

  const originalStatSync = fs.statSync;
  try {
    fs.statSync = () => ({ isFile: () => true, mode: 0o755 });
    const extensionless = scanner.classifyFile('', new Set(), '/games/game', 'linux');
    assert.equal(extensionless.type, 'exe');
    assert.equal(extensionless.extension, '');
  } finally {
    fs.statSync = originalStatSync;
  }

  const elf = scanner.classifyFile('.elf', new Set(), '/games/game.ELF', 'linux');
  assert.equal(elf.type, 'exe');
  assert.equal(elf.extension, '.elf');

  const iso = scanner.classifyFile('.iso', new Set(), '/games/game.iso', 'linux');
  assert.equal(iso.type, 'rom');
});

test('preserva executável sem extensão sem inventar uma extensão .exe', () => {
  const item = scanner.normalizeLibraryItem({
    path: path.join(os.tmpdir(), 'jogo-sem-extensao'),
    type: 'exe',
    extension: ''
  });

  assert.equal(item.type, 'exe');
  assert.equal(item.extension, '');
});

test('insere na biblioteca um executável Linux sem extensão', () => {
  const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse7-library-data-'));
  try {
    const itemPath = path.join(userDataPath, 'jogo-sem-extensao');
    fs.writeFileSync(itemPath, '#!/bin/sh\n');
    assert.equal(scanner.patchLibraryItem(userDataPath, itemPath, { type: 'exe' }).ok, true);

    const item = scanner.loadLibrary(userDataPath).items.find(entry => entry.path === itemPath);
    assert.equal(item.type, 'exe');
    assert.equal(item.extension, '');
  } finally {
    fs.rmSync(userDataPath, { recursive: true, force: true });
  }
});
