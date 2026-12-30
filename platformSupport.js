'use strict';

const fs = require('node:fs');
const path = require('node:path');

const LINUX_EXECUTABLE_EXTENSIONS = new Set([
  '.appimage',
  '.sh',
  '.run',
  '.x86_64',
  '.binary',
  '.elf'
]);

function isProcessRunning(pid) {
  const numericPid = Number(pid);
  if (!Number.isInteger(numericPid) || numericPid <= 0) return false;
  try {
    process.kill(numericPid, 0);
    return true;
  } catch (error) {
    // EPERM significa que o processo existe, mas não podemos sondá-lo.
    return error?.code === 'EPERM';
  }
}

function normalizeExtension(extension) {
  const value = String(extension || '').trim().toLowerCase();
  if (!value) return '';
  return value.startsWith('.') ? value : `.${value}`;
}

function isLinuxExecutableExtension(extension) {
  return LINUX_EXECUTABLE_EXTENSIONS.has(normalizeExtension(extension));
}

function isLinuxExecutableFile(filePath, platform = process.platform) {
  if (platform !== 'linux' || typeof filePath !== 'string' || !filePath) return false;
  if (isLinuxExecutableExtension(path.extname(filePath))) return true;
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() && (stat.mode & 0o111) !== 0;
  } catch (_) {
    return false;
  }
}

function isDirectExecutable(item, filePath, platform = process.platform) {
  const extension = path.extname(String(filePath || '')).toLowerCase();
  if (platform === 'linux') {
    return item?.type === 'exe' || isLinuxExecutableFile(filePath, platform);
  }
  return item?.type === 'exe' || extension === '.exe';
}

function executableExtensions(platform = process.platform) {
  if (platform === 'linux') return ['exe', 'appimage', 'sh', 'run', 'x86_64', 'binary', 'elf'];
  return ['exe'];
}

function resolveSteamExecutable(steamPath, platform = process.platform, env = process.env) {
  if (platform === 'win32') return steamPath ? path.join(steamPath, 'steam.exe') : null;
  if (platform !== 'linux') return null;
  if (env?.STEAM_EXECUTABLE) return env.STEAM_EXECUTABLE;

  const candidates = [
    steamPath,
    steamPath && path.join(steamPath, 'steam.sh'),
    steamPath && path.join(steamPath, 'steam'),
    steamPath && path.join(steamPath, 'ubuntu12_32', 'steam')
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch (_) {}
  }

  // O comando pode estar no PATH mesmo quando detectSteamPath não encontrou a pasta.
  return 'steam';
}

function pcsx2ExecutableCandidates(basePath, platform = process.platform, env = process.env) {
  const configured = env?.PCSX2_PATH;
  if (platform === 'linux') {
    return [
      configured,
      '/usr/bin/pcsx2',
      '/usr/bin/pcsx2-qt',
      '/usr/local/bin/pcsx2',
      '/usr/local/bin/pcsx2-qt',
      basePath && path.join(basePath, '.local', 'bin', 'pcsx2'),
      basePath && path.join(basePath, '.local', 'bin', 'pcsx2-qt')
    ].filter(Boolean);
  }

  return [
    configured,
    'C:\\Program Files (x86)\\PCSX2\\pcsx2.exe',
    'C:\\Program Files\\PCSX2\\pcsx2.exe',
    'C:\\PCSX2\\pcsx2.exe',
    basePath && path.join(basePath, 'PCSX2', 'pcsx2.exe')
  ].filter(Boolean);
}

module.exports = {
  LINUX_EXECUTABLE_EXTENSIONS,
  isProcessRunning,
  normalizeExtension,
  isLinuxExecutableExtension,
  isLinuxExecutableFile,
  isDirectExecutable,
  executableExtensions,
  resolveSteamExecutable,
  pcsx2ExecutableCandidates
};
