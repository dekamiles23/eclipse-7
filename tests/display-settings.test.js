'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  DEFAULT_SETTINGS,
  SETTINGS_FILENAME,
  normalizeSettings,
  parseResolution,
  parseScale,
  loadSettings,
  saveSettings,
  applyToWindow
} = require('../displaySettings');

function makeTempDir(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse7-display-settings-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function fakeWindow(fullscreen = false) {
  const calls = [];
  let isFullscreen = fullscreen;
  const window = {
    calls,
    webContents: {
      setZoomFactor: value => calls.push(['zoom', value])
    },
    isDestroyed: () => false,
    isFullScreen: () => isFullscreen,
    setFullScreen: value => {
      isFullscreen = value;
      calls.push(['fullscreen', value]);
    },
    setSize: (...args) => calls.push(['size', ...args]),
    center: () => calls.push(['center'])
  };
  return window;
}

test('normaliza resoluções e escalas sem aceitar valores inválidos', () => {
  assert.deepEqual(normalizeSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings({ resolution: '1920x1080', scale: '1.25' }), {
    resolution: '1920x1080',
    scale: 1.25
  });
  assert.equal(parseResolution('1280x720 '), null);
  assert.equal(parseResolution('1280x720'), '1280x720');
  assert.equal(parseScale(''), null);
  assert.equal(parseScale(true), null);
  assert.equal(parseScale(0.49), null);
  assert.equal(parseScale(2.01), null);
  assert.equal(parseScale('1.5'), 1.5);
});

test('salva e recarrega as preferências do perfil', t => {
  const directory = makeTempDir(t);
  const expected = { resolution: '1600x900', scale: 1.5 };

  assert.deepEqual(saveSettings(directory, expected), expected);
  assert.deepEqual(loadSettings(directory), expected);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(directory, SETTINGS_FILENAME), 'utf8')),
    expected
  );
  assert.deepEqual(fs.readdirSync(directory), [SETTINGS_FILENAME]);

  const replacement = { resolution: '800x600', scale: 0.75 };
  assert.deepEqual(saveSettings(directory, replacement), replacement);
  assert.deepEqual(loadSettings(directory), replacement);
});

test('preferências ausentes ou corrompidas usam o padrão sem apagar o arquivo', t => {
  const directory = makeTempDir(t);
  assert.deepEqual(loadSettings(directory), DEFAULT_SETTINGS);

  fs.mkdirSync(directory, { recursive: true });
  const filePath = path.join(directory, SETTINGS_FILENAME);
  fs.writeFileSync(filePath, '{invalid json', 'utf8');
  assert.deepEqual(loadSettings(directory), DEFAULT_SETTINGS);
  assert.equal(fs.readFileSync(filePath, 'utf8'), '{invalid json');
});

test('escala altera somente o zoom, preservando a resolução da janela', () => {
  const window = fakeWindow();
  const result = applyToWindow(window, { resolution: '1920x1080', scale: 1.25 }, { resize: false });

  assert.deepEqual(result, { resolution: '1920x1080', scale: 1.25 });
  assert.deepEqual(window.calls, [['zoom', 1.25]]);
});

test('resolução sai do fullscreen, redimensiona e centraliza a janela', () => {
  const window = fakeWindow(true);
  const result = applyToWindow(window, { resolution: '1024x768', scale: 0.75 }, {
    resize: true,
    exitFullscreen: true
  });

  assert.deepEqual(result, { resolution: '1024x768', scale: 0.75 });
  assert.deepEqual(window.calls, [
    ['zoom', 0.75],
    ['fullscreen', false],
    ['size', 1024, 768, true],
    ['center']
  ]);
});

test('troca de perfil não força a saída do fullscreen', () => {
  const window = fakeWindow(true);
  applyToWindow(window, { resolution: '1280x720', scale: 1.1 });

  assert.deepEqual(window.calls, [['zoom', 1.1]]);
});

test('as duas telas de configurações expõem resolução e escala ligadas', () => {
  for (const filename of ['index.html', 'configuracoes.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', filename), 'utf8');
    assert.match(html, /id="resolutionSelect" onchange="applyResolution\(this\.value\)"/);
    assert.match(html, /id="interfaceScaleSelect"[^>]*onchange="applyInterfaceScale\(this\.value\)"/);
    assert.match(html, /value="1920x1080"/);
    assert.match(html, /value="2">200%</);
  }
});
