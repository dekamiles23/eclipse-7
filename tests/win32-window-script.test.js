const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const projectRoot = path.join(__dirname, '..');

test('empacotado em app.asar extrai o script e passa o caminho temporário ao PowerShell', async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse7-win32-test-'));
  const archiveDirectory = path.join(tempRoot, 'resources', 'app.asar');
  const modulePath = path.join(archiveDirectory, 'win32Window.js');
  const sourceScriptPath = path.join(archiveDirectory, 'win32Window.ps1');
  const expectedExtractedPath = path.join(os.tmpdir(), `eclipse7-win32Window-${process.pid}.ps1`);
  const childProcess = require('node:child_process');
  const originalExecFile = childProcess.execFile;
  const calls = [];
  let packagedModule;

  fs.mkdirSync(archiveDirectory, { recursive: true });
  fs.copyFileSync(path.join(projectRoot, 'win32Window.js'), modulePath);
  fs.copyFileSync(path.join(projectRoot, 'win32Window.ps1'), sourceScriptPath);

  childProcess.execFile = (file, args, options, callback) => {
    calls.push({ file, args });
    const output = args.includes('-CloseHwnd') ? '{"success":true}' : '[]';
    callback(null, output, '');
  };

  try {
    packagedModule = require(modulePath);
  } finally {
    childProcess.execFile = originalExecFile;
  }

  try {
    assert.equal(packagedModule.SCRIPT_PATH, expectedExtractedPath);
    assert.doesNotMatch(packagedModule.SCRIPT_PATH, /app\.asar/i);

    await packagedModule.listWindows();
    assert.equal(await packagedModule.closeWindow('123'), true);

    assert.equal(calls.length, 2);
    for (const call of calls) {
      assert.equal(call.file, 'powershell.exe');
      const fileFlag = call.args.indexOf('-File');
      assert.notEqual(fileFlag, -1);
      assert.equal(call.args[fileFlag + 1], expectedExtractedPath);
    }
    assert.equal(
      fs.readFileSync(expectedExtractedPath, 'utf8'),
      fs.readFileSync(path.join(projectRoot, 'win32Window.ps1'), 'utf8')
    );
  } finally {
    if (fs.existsSync(expectedExtractedPath)) fs.unlinkSync(expectedExtractedPath);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
