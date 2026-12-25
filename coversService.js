/**
 * coversService.js — Download automático de capas via RAWG (PC) e TheGamesDB (emuladores).
 * Salva em <userDataRoot>/covers/<gameId>.jpg e atualiza localCoverPath na biblioteca.
 */

const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

// ===== PLATAFORMAS =====
const PLATFORM_MAP = {
  pc:        { source: "rawg",       tgdbId: null,  label: "PC" },
  ps2:       { source: "thegamesdb", tgdbId: 11,    label: "PS2" },
  ps1:       { source: "thegamesdb", tgdbId: 10,    label: "PS1" },
  gamecube:  { source: "thegamesdb", tgdbId: 2,     label: "GameCube" },
  wii:       { source: "thegamesdb", tgdbId: 9,     label: "Wii" },
  gameboy:   { source: "thegamesdb", tgdbId: 4,     label: "Game Boy" },
  gba:       { source: "thegamesdb", tgdbId: 5,     label: "GBA" },
  nds:       { source: "thegamesdb", tgdbId: 8,     label: "Nintendo DS" },
};

// Extensões associadas a cada plataforma (para filtrar a biblioteca)
const PLATFORM_EXTENSIONS = {
  pc:        [".exe"],
  ps2:       [".iso", ".bin", ".cue", ".chd", ".img"],
  ps1:       [".iso", ".bin", ".cue", ".img"],
  gamecube:  [".iso", ".gcm", ".rvz", ".wbfs"],
  wii:       [".iso", ".wbfs", ".rvz"],
  gameboy:   [".gb", ".gbc", ".gba"],
  gba:       [".gba"],
  nds:       [".nds"],
};

// ===== DOWNLOAD BINÁRIO =====
/**
 * @param {string} url
 * @param {string} destPath
 * @returns {Promise<boolean>}
 */
function downloadBinary(url, destPath) {
  return new Promise((resolve) => {
    const proto = url.startsWith("https") ? https : http;
    const file = fs.createWriteStream(destPath);

    const req = proto.get(url, { headers: { "User-Agent": "Eclipse7-Launcher/1.0" } }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        file.close();
        try { fs.unlinkSync(destPath); } catch (_) {}
        const loc = res.headers.location;
        if (loc) { downloadBinary(loc, destPath).then(resolve); return; }
        resolve(false);
        return;
      }
      if (res.statusCode !== 200) {
        file.close();
        try { fs.unlinkSync(destPath); } catch (_) {}
        resolve(false);
        return;
      }
      res.pipe(file);
      file.on("finish", () => {
        file.close();
        try { resolve(fs.statSync(destPath).size > 500); } catch (_) { resolve(false); }
      });
    });

    req.on("error", () => {
      try { file.close(); fs.unlinkSync(destPath); } catch (_) {}
      resolve(false);
    });
    file.on("error", () => resolve(false));
  });
}

// ===== FETCH JSON =====
/**
 * @param {string} url
 * @returns {Promise<any>}
 */
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith("https") ? https : http;
    proto.get(url, { headers: { "User-Agent": "Eclipse7-Launcher/1.0" } }, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on("error", reject);
  });
}

// ===== RAWG (PC) =====
/**
 * Busca capa via RAWG (sem API key — endpoint público).
 * @param {string} title
 * @returns {Promise<string|null>} URL da imagem ou null
 */
async function fetchCoverRawg(title) {
  try {
    const q = encodeURIComponent(title.replace(/\.[^.]+$/, "").trim());
    const url = `https://api.rawg.io/api/games?search=${q}&page_size=1`;
    const data = await fetchJson(url);
    const img = data?.results?.[0]?.background_image;
    return img || null;
  } catch (_) {
    return null;
  }
}

// ===== THEGAMESDB =====
const TGDB_BASE = "https://api.thegamesdb.net/v1";
// Chave pública de demonstração do TheGamesDB (sem autenticação necessária para busca básica)
const TGDB_APIKEY = ""; // deixar vazio usa o endpoint público sem key

/**
 * Busca capa via TheGamesDB.
 * @param {string} title
 * @param {number} platformId
 * @returns {Promise<string|null>}
 */
async function fetchCoverTgdb(title, platformId) {
  try {
    const q = encodeURIComponent(title.replace(/\.[^.]+$/, "").trim());
    const keyParam = TGDB_APIKEY ? `&apikey=${TGDB_APIKEY}` : "";
    const searchUrl = `${TGDB_BASE}/Games/ByGameName?name=${q}&filter[platform]=${platformId}&fields=id${keyParam}`;
    const searchData = await fetchJson(searchUrl);
    const gameId = searchData?.data?.games?.[0]?.id;
    if (!gameId) return null;

    const imgUrl = `${TGDB_BASE}/Games/Images?games_id=${gameId}&filter[type]=boxart${keyParam}`;
    const imgData = await fetchJson(imgUrl);
    const baseUrl = imgData?.data?.base_url?.original || "https://cdn.thegamesdb.net/images/original/";
    const images = imgData?.data?.images?.[gameId];
    if (!images || !images.length) return null;

    const front = images.find((i) => i.side === "front") || images[0];
    return front?.filename ? `${baseUrl}${front.filename}` : null;
  } catch (_) {
    return null;
  }
}

// ===== LÓGICA PRINCIPAL =====
/**
 * Gera um ID único para o item (baseado no path).
 * @param {string} itemPath
 */
function gameIdFromPath(itemPath) {
  const base = path.basename(itemPath, path.extname(itemPath));
  // Remove caracteres inválidos para nome de arquivo
  return base.replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 60) + "_" + Math.abs(hashCode(itemPath)).toString(36);
}

function hashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h;
}

/**
 * Filtra itens da biblioteca pela plataforma selecionada.
 * @param {import('./scanner').LibraryItem[]} items
 * @param {string} platform
 */
function filterByPlatform(items, platform) {
  const exts = PLATFORM_EXTENSIONS[platform];
  if (!exts) return [];
  const extSet = new Set(exts.map((e) => e.toLowerCase()));
  return items.filter((it) => {
    if (it.hidden) return false;
    const ext = (it.extension || path.extname(it.path || "")).toLowerCase();
    const normExt = ext.startsWith(".") ? ext : `.${ext}`;
    return extSet.has(normExt);
  });
}

/**
 * Baixa capas para todos os jogos de uma plataforma.
 * @param {{
 *   userDataRoot: string,
 *   items: import('./scanner').LibraryItem[],
 *   platform: string,
 *   onlyMissing: boolean,
 *   onProgress: (current: number, total: number, title: string) => void,
 * }} opts
 * @returns {Promise<{ downloaded: number, skipped: number, failed: number, results: Array<{path:string, coverPath:string|null}> }>}
 */
async function downloadCoversForPlatform({ userDataRoot, items, platform, onlyMissing, onProgress }) {
  const platformInfo = PLATFORM_MAP[platform];
  if (!platformInfo) throw new Error(`Plataforma desconhecida: ${platform}`);

  const targets = filterByPlatform(items, platform);
  const coversDir = path.join(userDataRoot, "covers");
  fs.mkdirSync(coversDir, { recursive: true });

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;
  const results = [];

  for (let i = 0; i < targets.length; i++) {
    const it = targets[i];
    const title = it.displayName || it.title || path.basename(it.path, path.extname(it.path));

    onProgress(i + 1, targets.length, title);

    // Pula se já tem capa e onlyMissing=true
    if (onlyMissing && it.localCoverPath) {
      try {
        if (fs.existsSync(it.localCoverPath) && fs.statSync(it.localCoverPath).size > 500) {
          skipped++;
          results.push({ path: it.path, coverPath: it.localCoverPath });
          continue;
        }
      } catch (_) {}
    }

    const gameId = gameIdFromPath(it.path);
    const destPath = path.join(coversDir, `${gameId}.jpg`);

    // Já existe no disco
    if (fs.existsSync(destPath)) {
      try {
        if (fs.statSync(destPath).size > 500) {
          skipped++;
          results.push({ path: it.path, coverPath: destPath });
          continue;
        }
      } catch (_) {}
    }

    // Busca URL da capa
    let coverUrl = null;
    try {
      if (platformInfo.source === "rawg") {
        coverUrl = await fetchCoverRawg(title);
      } else {
        coverUrl = await fetchCoverTgdb(title, platformInfo.tgdbId);
        // Fallback para RAWG se TheGamesDB não encontrar
        if (!coverUrl) {
          coverUrl = await fetchCoverRawg(title);
        }
      }
    } catch (_) {}

    if (!coverUrl) {
      failed++;
      results.push({ path: it.path, coverPath: null });
      continue;
    }

    // Baixa a imagem
    const ok = await downloadBinary(coverUrl, destPath);
    if (ok) {
      downloaded++;
      results.push({ path: it.path, coverPath: destPath });
    } else {
      failed++;
      results.push({ path: it.path, coverPath: null });
    }
  }

  return { downloaded, skipped, failed, results };
}

module.exports = {
  PLATFORM_MAP,
  PLATFORM_EXTENSIONS,
  filterByPlatform,
  downloadCoversForPlatform,
  fetchCoverRawg,
  fetchCoverTgdb,
  gameIdFromPath,
  downloadBinary,
};
