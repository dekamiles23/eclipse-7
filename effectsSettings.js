'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SETTINGS_FILENAME = 'effects-settings.json';
const VALID_FRAMES = new Set(['none', 'tv1', 'tv2']);

const DEFAULT_SETTINGS = {
  frame: 'none',
  intro: false,
  oldTv: false
};

function defaults() {
  return { ...DEFAULT_SETTINGS };
}

function normalizeSettings(value) {
  const source = value !== null && typeof value === 'object' ? value : {};

  return {
    frame: VALID_FRAMES.has(source.frame) ? source.frame : DEFAULT_SETTINGS.frame,
    intro: source.intro === undefined ? DEFAULT_SETTINGS.intro : Boolean(source.intro),
    oldTv: source.oldTv === undefined ? DEFAULT_SETTINGS.oldTv : Boolean(source.oldTv)
  };
}

function loadSettings(userDataPath) {
  try {
    if (typeof userDataPath !== 'string' || userDataPath.length === 0) {
      return defaults();
    }

    const filePath = path.join(userDataPath, SETTINGS_FILENAME);
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults();
    }

    return normalizeSettings(parsed);
  } catch (_) {
    return defaults();
  }
}

function saveSettings(userDataPath, settings) {
  if (typeof userDataPath !== 'string' || userDataPath.length === 0) {
    throw new TypeError('userDataPath must be a non-empty string');
  }

  const normalized = normalizeSettings(settings);
  fs.mkdirSync(userDataPath, { recursive: true });

  const filePath = path.join(userDataPath, SETTINGS_FILENAME);
  const tempPath = path.join(
    userDataPath,
    `.effects-settings-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`
  );

  try {
    fs.writeFileSync(tempPath, JSON.stringify(normalized), {
      encoding: 'utf8',
      flag: 'wx'
    });
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    try {
      fs.unlinkSync(tempPath);
    } catch (_) {
      // The temporary file may not have been created or may already be renamed.
    }
    throw error;
  }

  return normalized;
}

module.exports = {
  DEFAULT_SETTINGS,
  normalizeSettings,
  loadSettings,
  saveSettings
};
