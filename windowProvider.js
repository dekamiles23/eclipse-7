'use strict';

function loadWindowProvider(platform = process.platform) {
  if (platform === 'linux') return require('./linuxWindow');
  return require('./win32Window');
}

const provider = loadWindowProvider();

module.exports = {
  ...provider,
  loadWindowProvider
};
