const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

/**
 * Detecta o caminho de instalação da Steam
 */
function detectSteamPath() {
  const platform = os.platform();
  const possiblePaths = [];
  if (process.env.STEAM_PATH) possiblePaths.push(process.env.STEAM_PATH);

  if (platform === "win32") {
    possiblePaths.push(
      "C:\\Program Files (x86)\\Steam",
      "C:\\Program Files\\Steam",
      path.join(process.env.ProgramFiles || "C:\\Program Files", "Steam"),
      path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Steam")
    );
  } else if (platform === "linux") {
    possiblePaths.push(
      path.join(os.homedir(), ".steam/steam"),
      path.join(os.homedir(), ".local/share/Steam")
    );
  } else if (platform === "darwin") {
    possiblePaths.push(
      path.join(os.homedir(), "Library/Application Support/Steam")
    );
  }

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }

  if (platform === "win32") {
    const candidates = [];
    try {
      const executable = execFileSync("powershell.exe", [
        "-NoProfile", "-NonInteractive", "-Command",
        "Get-Process -Name steam -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Path"
      ], { encoding: "utf8", windowsHide: true, timeout: 3000 }).trim();
      if (executable) candidates.push(path.dirname(executable));
    } catch (_) {}

    try {
      const output = execFileSync("reg", [
        "query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"
      ], { encoding: "utf8", windowsHide: true, timeout: 3000 });
      const match = output.match(/SteamPath\s+REG_\w+\s+(.+)/i);
      if (match) candidates.push(match[1].trim());
    } catch (_) {}

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) return path.normalize(candidate);
    }
  }
  return null;
}

/**
 * Parse VDF (Valve Data Format) simplificado
 */
function parseVDF(content) {
  const result = {};
  const lines = content.split("\n");
  const stack = [result];
  let current = result;

  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith("//")) continue;

    if (line === "{") {
      continue;
    } else if (line === "}") {
      stack.pop();
      current = stack[stack.length - 1];
    } else {
      const match = line.match(/"([^"]+)"\s+"([^"]*)"/);
      if (match) {
        const [, key, value] = match;
        current[key] = value;
      } else {
        const keyMatch = line.match(/"([^"]+)"/);
        if (keyMatch) {
          const key = keyMatch[1];
          current[key] = {};
          stack.push(current[key]);
          current = current[key];
        }
      }
    }
  }

  return result;
}

/**
 * Lê as pastas de biblioteca da Steam
 */
function getLibraryFolders(steamPath) {
  const vdfPath = path.join(steamPath, "steamapps", "libraryfolders.vdf");
  
  if (!fs.existsSync(vdfPath)) {
    throw new Error("Arquivo libraryfolders.vdf não encontrado");
  }

  const content = fs.readFileSync(vdfPath, "utf8");
  const parsed = parseVDF(content);
  const folders = [];

  // Adiciona pasta principal
  folders.push(path.join(steamPath, "steamapps"));

  // ✅ CORREÇÃO: Lê TODAS as pastas da biblioteca Steam, não só 2
  if (parsed.libraryfolders || parsed.LibraryFolders) {
    const libs = parsed.libraryfolders || parsed.LibraryFolders;
    for (const key in libs) {
      // ✅ Lê TANTO chaves numéricas QUANTO os atributos diretamente
      if (typeof libs[key] === "object") {
        if (libs[key].path) {
          folders.push(path.join(libs[key].path, "steamapps"));
        } else {
          // ✅ Verifica se tem path diretamente dentro de cada entrada
          for (const innerKey in libs[key]) {
            if (typeof libs[key][innerKey] === "object" && libs[key][innerKey].path) {
              folders.push(path.join(libs[key][innerKey].path, "steamapps"));
            }
          }
        }
      }
    }
  }

  return folders;
}

/**
 * Lê informações de um jogo a partir do appmanifest
 */
function parseAppManifest(manifestPath) {
  try {
    const content = fs.readFileSync(manifestPath, "utf8");
    const parsed = parseVDF(content);
    
    const appState = parsed.AppState || {};
    return {
      appid: appState.appid,
      name: appState.name || "Jogo Desconhecido",
      installdir: appState.installdir,
    };
  } catch (err) {
    console.warn(`[Steam] Erro ao ler ${manifestPath}:`, err.message);
    return null;
  }
}

/**
 * Escaneia todos os jogos instalados
 */
function scanSteamGames(steamPath) {
  const games = [];
  const folders = getLibraryFolders(steamPath);

  for (const folder of folders) {
    if (!fs.existsSync(folder)) continue;

    const files = fs.readdirSync(folder);
    for (const file of files) {
      if (file.startsWith("appmanifest_") && file.endsWith(".acf")) {
        const manifestPath = path.join(folder, file);
        const game = parseAppManifest(manifestPath);
        if (game && game.appid && game.name) {
          games.push(game);
        }
      }
    }
  }

  return games;
}

/**
 * Importa jogos da Steam para a biblioteca do Eclipse-7
 */
async function importSteamGames(userDataPath, onMetadataUpdated = () => {}) {
  const steamPath = detectSteamPath();
  
  if (!steamPath) {
    return { ok: false, error: "Steam não encontrada no sistema" };
  }

  try {
    const games = scanSteamGames(steamPath);
    
    if (!games.length) {
      return { ok: false, error: "Nenhum jogo encontrado na Steam" };
    }

    // Carrega biblioteca ATUALIZADA SEM CACHE
    const scanner = require("./scanner");
    const MetadataManager = require("./metadataManager");
    const lib = scanner.loadLibrary(userDataPath);
    const metadataManager = new MetadataManager(userDataPath);
    let added = 0;

    for (const game of games) {
      const steamUrl = `steam://run/${game.appid}`;
      
      const existing = lib.items.find(item =>
        scanner.libraryKey(item.path) === scanner.libraryKey(steamUrl) ||
        (item.steamAppId && String(item.steamAppId) === String(game.appid))
      );
      if (existing) {
        delete existing.hidden;
        continue;
      }
      lib.items.push({
        path: steamUrl,
        type: "steam",
        title: game.name,
        displayName: game.name,
        steamAppId: game.appid,
        extension: ".steam",
        hidden: false,
        localCoverPath: null,
      });
      
      added++;
    }

    scanner.saveLibrary(userDataPath, lib.items);
    require("./appState").saveNow(userDataPath);
    (async () => {
      for (let i = 0; i < games.length; i += 8) {
        await Promise.allSettled(games.slice(i, i + 8).map(game =>
          metadataManager.importSteamGame(`steam://run/${game.appid}`, game.appid, game.name)
        ));
        onMetadataUpdated();
      }
    })().catch(err => console.warn('[Steam] Metadados:', err.message));

    return {
      ok: true,
      total: games.length,
      added,
      steamPath,
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  detectSteamPath,
  scanSteamGames,
  importSteamGames,
};
