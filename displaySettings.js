'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SETTINGS_FILENAME = 'display-settings.json';
const RESOLUTIONS = Object.freeze({
  '640x480': Object.freeze([640, 480]),
  '800x600': Object.freeze([800, 600]),
  '1024x768': Object.freeze([1024, 768]),
  '1280x720': Object.freeze([1280, 720]),
  '1366x768': Object.freeze([1366, 768]),
  '1600x900': Object.freeze([1600, 900]),
  '1920x1080': Object.freeze([1920, 1080])
});
const DEFAULT_SETTINGS = Object.freeze({ resolution: '1280x720', scale: 1 });
const MIN_SCALE = 0.5;
const MAX_SCALE = 2;

function defaults() {
  return { ...DEFAULT_SETTINGS };
}

function parseResolution(value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(RESOLUTIONS, value)
    ? value
    : null;
}

function parseScale(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;

  const scale = Number(value);
  if (!Number.isFinite(scale) || scale < MIN_SCALE || scale > MAX_SCALE) return null;
  return Math.round(scale * 100) / 100;
}

function normalizeSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    resolution: parseResolution(source.resolution) || DEFAULT_SETTINGS.resolution,
    scale: parseScale(source.scale) ?? DEFAULT_SETTINGS.scale
  };
}

function getResolutionSize(value) {
  const resolution = parseResolution(value);
  return resolution ? [...RESOLUTIONS[resolution]] : null;
}

function loadSettings(userDataPath) {
  try {
    if (typeof userDataPath !== 'string' || !userDataPath) return defaults();
    const filePath = path.join(userDataPath, SETTINGS_FILENAME);
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaults();
    return normalizeSettings(parsed);
  } catch (_) {
    return defaults();
  }
}

function saveSettings(userDataPath, settings) {
  if (typeof userDataPath !== 'string' || !userDataPath) {
    throw new TypeError('userDataPath must be a non-empty string');
  }

  const normalized = normalizeSettings(settings);
  fs.mkdirSync(userDataPath, { recursive: true });

  const filePath = path.join(userDataPath, SETTINGS_FILENAME);
  const tempPath = path.join(
    userDataPath,
    `.display-settings-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`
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
      // O arquivo temporário pode não ter sido criado ou já ter sido renomeado.
    }
    throw error;
  }

  return normalized;
}

/**
 * Aplica a escala à interface e, quando solicitado, o tamanho à janela.
 * A resolução nunca é alterada pelo zoom da interface.
 */
function applyToWindow(window, value, options = {}) {
  if (!window || (typeof window.isDestroyed === 'function' && window.isDestroyed())) {
    throw new TypeError('window must be available');
  }
  if (!window.webContents || typeof window.webContents.setZoomFactor !== 'function') {
    throw new TypeError('window.webContents.setZoomFactor must be available');
  }

  const settings = normalizeSettings(value);
  window.webContents.setZoomFactor(settings.scale);
  if (options.resize === false) return settings;

  const isFullscreen = typeof window.isFullScreen === 'function' && window.isFullScreen();
  if (isFullscreen && options.exitFullscreen) {
    if (typeof window.setFullScreen !== 'function') {
      throw new TypeError('window.setFullScreen must be available');
    }
    window.setFullScreen(false);
  }

  const stillFullscreen = typeof window.isFullScreen === 'function' && window.isFullScreen();
  if (!stillFullscreen) {
    const size = getResolutionSize(settings.resolution);
    if (typeof window.setSize !== 'function') {
      throw new TypeError('window.setSize must be available');
    }
    window.setSize(size[0], size[1], true);
    if (typeof window.center === 'function') window.center();
  }

  return settings;
}

module.exports = {
  SETTINGS_FILENAME,
  RESOLUTIONS,
  DEFAULT_SETTINGS,
  MIN_SCALE,
  MAX_SCALE,
  parseResolution,
  parseScale,
  normalizeSettings,
  getResolutionSize,
  loadSettings,
  saveSettings,
  applyToWindow
};
