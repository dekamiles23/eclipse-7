'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  DEFAULT_SETTINGS,
  normalizeSettings,
  loadSettings,
  saveSettings
} = require('../effectsSettings');

function makeTempDir(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse7-effects-settings-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('exports defaults and normalizes valid, invalid, and missing values', () => {
  assert.deepEqual(DEFAULT_SETTINGS, { frame: 'none', intro: false, oldTv: false });
  assert.deepEqual(normalizeSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings({ frame: 'tv2' }), {
    frame: 'tv2',
    intro: false,
    oldTv: false
  });
  assert.deepEqual(normalizeSettings({ frame: 'tv1', intro: 1, oldTv: 0 }), {
    frame: 'tv1',
    intro: true,
    oldTv: false
  });
  assert.deepEqual(normalizeSettings({ frame: 'invalid', intro: 'yes', oldTv: '' }), {
    frame: 'none',
    intro: true,
    oldTv: false
  });
});

test('saveSettings creates the profile directory and loadSettings round trips normalized JSON', t => {
  const tempRoot = makeTempDir(t);
  const profileDirectory = path.join(tempRoot, 'active-profile');
  const settingsFile = path.join(profileDirectory, 'effects-settings.json');
  const expected = { frame: 'tv2', intro: true, oldTv: false };

  assert.deepEqual(
    saveSettings(profileDirectory, { frame: 'tv2', intro: 1, oldTv: 0 }),
    expected
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), expected);
  assert.deepEqual(loadSettings(profileDirectory), expected);
  assert.deepEqual(fs.readdirSync(profileDirectory), ['effects-settings.json']);

  const replacement = { frame: 'tv1', intro: false, oldTv: true };
  assert.deepEqual(saveSettings(profileDirectory, replacement), replacement);
  assert.deepEqual(loadSettings(profileDirectory), replacement);
});

test('loadSettings returns defaults for missing and corrupt data without changing files', t => {
  const tempRoot = makeTempDir(t);
  const profileDirectory = path.join(tempRoot, 'active-profile');

  assert.deepEqual(loadSettings(profileDirectory), DEFAULT_SETTINGS);
  assert.equal(fs.existsSync(profileDirectory), false);

  fs.mkdirSync(profileDirectory);
  const settingsFile = path.join(profileDirectory, 'effects-settings.json');
  const corruptJson = '{not valid json';
  fs.writeFileSync(settingsFile, corruptJson, 'utf8');

  assert.deepEqual(loadSettings(profileDirectory), DEFAULT_SETTINGS);
  assert.equal(fs.readFileSync(settingsFile, 'utf8'), corruptJson);
});
