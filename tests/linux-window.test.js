'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');

test('seleciona o provider Linux sem substituir o provider Windows', () => {
  const { loadWindowProvider } = require('../windowProvider');
  assert.equal(loadWindowProvider('linux'), require('../linuxWindow'));
  assert.equal(loadWindowProvider('win32'), require('../win32Window'));
});

test('interpreta geometria, PID, título e identificadores das janelas Linux', () => {
  const { parseWmctrlLine, parseWindowIds, windowNumber } = require('../linuxWindow');
  const window = parseWmctrlLine('0x00000002  -1  -10  20  1024  768  99  host  Titolo do jogo');

  assert.equal(window.hwnd, '0x00000002');
  assert.equal(window.pid, 99);
  assert.equal(window.title, 'Titolo do jogo');
  assert.deepEqual(window.rect, { x: -10, y: 20, width: 1024, height: 768 });
  assert.equal(windowNumber('0x10'), 16);
  assert.deepEqual(Array.from(parseWindowIds('1\n2 0x10')), [1, 2, 16]);
});

test('lista e fecha janelas Linux usando os comandos nativos', async () => {
  const linuxPath = require.resolve('../linuxWindow');
  const originalExecFile = childProcess.execFile;
  const calls = [];

  childProcess.execFile = (file, args, options, callback) => {
    calls.push({ file, args });
    let stdout = '';
    if (file === 'wmctrl' && args[0] === '-l') {
      stdout = '0x00000001  0  10  20  800  600  42  host  Game Title\n';
    } else if (file === 'xdotool' && args[0] === 'search') {
      stdout = '1\n';
    } else if (file === 'xdotool' && args[0] === 'getactivewindow') {
      stdout = '1\n';
    } else if (file === 'wmctrl' && args[0] === '-i') {
      stdout = '';
    } else {
      callback(new Error('Comando inesperado'), '', 'Comando inesperado');
      return;
    }
    callback(null, stdout, '');
  };

  delete require.cache[linuxPath];
  let linuxWindow;
  try {
    linuxWindow = require(linuxPath);
  } finally {
    childProcess.execFile = originalExecFile;
  }

  try {
    const windows = await linuxWindow.listWindows();
    assert.equal(windows.length, 1);
    assert.equal(windows[0].hwnd, '0x00000001');
    assert.equal(windows[0].pid, 42);
    assert.equal(windows[0].title, 'Game Title');
    assert.equal(windows[0].foreground, true);
    assert.deepEqual(windows[0].rect, { x: 10, y: 20, width: 800, height: 600 });

    assert.equal(await linuxWindow.closeWindow('0x00000001'), true);
    const closeCall = calls.find(call => call.args[0] === '-i');
    assert.deepEqual(closeCall.args, ['-i', '-c', '0x00000001']);
  } finally {
    delete require.cache[linuxPath];
  }
});
