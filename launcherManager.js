/**
 * Execução: ROM com emulador escolhido (vários por extensão) ou .exe direto.
 */

const path = require("path");
const { execFile } = require("child_process");
const { findEmulatorsForExtension } = require("./emulatorManager");

/**
 * @typedef {{ path: string, type: 'rom' | 'exe', emulatorId?: string }} LaunchTarget
 * @typedef {{ id: string, name: string, executablePath: string, supportedExtensions: string[] }} Emulator
 */

function execFileDetached(file, args, extraOptions = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      {
        detached: true,
        stdio: "ignore",
        windowsHide: false,
        ...extraOptions,
      },
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
    child.unref();
    resolve._pid = child.pid;
  });
}

/**
 * Lança e retorna o PID do processo filho.
 * @param {string} file
 * @param {string[]} args
 * @param {object} extraOptions
 * @returns {Promise<number>} pid
 */
function execFileDetachedWithPid(file, args, extraOptions = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      { detached: true, stdio: "ignore", windowsHide: false, ...extraOptions },
      (err) => { if (err && !child.pid) reject(err); }
    );
    child.unref();
    if (child.pid) resolve(child.pid);
    else child.on("spawn", () => resolve(child.pid));
    child.on("error", reject);
  });
}

/**
 * @param {LaunchTarget} item
 * @param {Emulator[]} emulators
 * @returns {Promise<void>}
 */
/**
 * @param {LaunchTarget} item
 * @param {Emulator[]} emulators
 * @returns {Promise<number>} pid do processo lançado
 */
async function launchItem(item, emulators) {
  const targetPath = path.normalize(String(item.path));
  const ext = path.extname(targetPath).toLowerCase();

  if (item.type === "exe" || ext === ".exe") {
    const cwd = path.dirname(targetPath);
    console.log(`[launcher] Executando EXE diretamente: ${targetPath} (cwd: ${cwd})`);
    const pid = await execFileDetachedWithPid(targetPath, [], { cwd });
    return pid;
  }

  const matches = findEmulatorsForExtension(emulators, ext);
  if (!matches.length) {
    throw new Error(
      `Nenhum emulador cadastrado para a extensão "${ext}". Cadastre um emulador compatível na aba Extensões.`
    );
  }

  /** @type {Emulator | undefined} */
  let emu;

  if (item.emulatorId) {
    emu = matches.find((e) => e.id === item.emulatorId);
    if (!emu) {
      throw new Error("O emulador escolhido não está na lista de compatíveis para esta extensão.");
    }
  } else if (matches.length === 1) {
    emu = matches[0];
  } else {
    throw new Error(
      `Existem ${matches.length} emuladores para "${ext}". Escolha qual usar nos botões da biblioteca.`
    );
  }

  const emuPath = path.normalize(emu.executablePath);
  const cwd = path.dirname(emuPath);
  console.log(`[launcher] ROM: ${targetPath}`);
  console.log(`[launcher] Emulador: ${emu.name} (${emuPath}) cwd: ${cwd}`);
  const pid = await execFileDetachedWithPid(emuPath, [targetPath], { cwd });
  return pid;
}

module.exports = {
  launchItem,
  execFileDetached,
  execFileDetachedWithPid,
};
