'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  normalizeSteamUri,
  getSteamAppId,
  resolveSteamAppId
} = require('../steamUri');
const scanner = require('../scanner');

const bs = String.fromCharCode(92);

test('normaliza URIs Steam e recupera AppID de caminhos corrompidos', () => {
  const corrupted = `.${bs}steam:${bs}run${bs}730`;
  const values = [
    'steam://run/730',
    'steam://rungameid/730',
    `steam:${bs}run${bs}730`,
    corrupted
  ];

  for (const value of values) {
    assert.equal(normalizeSteamUri(value), 'steam://run/730');
    assert.equal(getSteamAppId(value), '730');
  }

  const normalized = scanner.normalizeLibraryItem({
    path: corrupted,
    type: 'steam',
    extension: '.steam'
  });
  assert.equal(normalized.path, 'steam://run/730');
  assert.equal(scanner.libraryKey(corrupted), scanner.libraryKey('steam://run/730'));
});

test('resolve AppID de arquivo .steam pelo conteúdo sem modificar o arquivo', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-steam-uri-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const shortcut = path.join(directory, 'Half-Life.steam');
  fs.writeFileSync(shortcut, 'steam://run/70\n', 'utf8');

  assert.equal(resolveSteamAppId(shortcut), '70');
  assert.equal(fs.readFileSync(shortcut, 'utf8'), 'steam://run/70\n');
});

test('usa metadados e rejeita valores sem AppID válido', () => {
  assert.equal(getSteamAppId('qualquer-caminho', '440'), '440');
  assert.equal(getSteamAppId(`C:${bs}games${bs}440.steam`), '440');
  assert.equal(getSteamAppId('jogo-sem-numero.steam'), null);
  assert.equal(resolveSteamAppId('steam://run/not-a-number'), null);
});

test('consolida duplicatas Steam em memória sem reescrever o JSON', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-steam-library-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'sagile-app-data.json');
  const corrupted = `.${bs}steam:${bs}run${bs}730`;
  const data = {
    version: 3,
    library: {
      items: [
        { path: corrupted, type: 'steam', extension: '.steam' },
        { path: 'steam://run/730', type: 'steam', extension: '.steam', steamAppId: '730' }
      ]
    }
  };
  fs.writeFileSync(file, JSON.stringify(data), 'utf8');
  const original = fs.readFileSync(file, 'utf8');

  const items = scanner.loadLibrary(directory).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].path, 'steam://run/730');
  assert.equal(fs.readFileSync(file, 'utf8'), original);
});
