/**
 * Cliente mínimo para API pública do RetroAchievements (HTTPS + JSON).
 * Documentação: https://api-docs.retroachievements.org/
 */

const fs = require("fs");
const path = require("path");
const https = require("https");

const RA_API = "https://retroachievements.org/API/";
const MEDIA_BASE = "https://media.retroachievements.org";

/**
 * @param {string} urlString
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<any>}
 */
function httpsGetJson(urlString, opts = {}) {
  const timeoutMs = opts.timeoutMs != null ? opts.timeoutMs : 45000;
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlString,
      {
        headers: { Accept: "application/json", "User-Agent": "SAGILE-Electron/1.0" },
      },
      (res) => {
        let body = "";
        res.on("data", (c) => {
          body += c;
        });
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${body.slice(0, 200)}`));
            return;
          }
          try {
            resolve(JSON.parse(body || "{}"));
          } catch (e) {
            reject(new Error("Resposta não é JSON válido"));
          }
        });
      }
    );
    req.on("error", reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      reject(new Error("Timeout na requisição"));
    });
  });
}

/**
 * @param {string | null | undefined} rel
 * @returns {string | null}
 */
function toMediaUrl(rel) {
  if (!rel || typeof rel !== "string") return null;
  const r = rel.startsWith("/") ? rel : `/${rel}`;
  return `${MEDIA_BASE}${r}`;
}

/**
 * @param {any} row
 * @returns {{ id: number, title: string }}
 */
function normalizeGameRow(row) {
  if (!row || typeof row !== "object") return null;
  const id = row.ID != null ? Number(row.ID) : row.id != null ? Number(row.id) : NaN;
  const title = row.Title != null ? String(row.Title) : row.title != null ? String(row.title) : "";
  if (!Number.isFinite(id) || !title) return null;
  return { id, title };
}

/**
 * @param {string} apiKey
 * @returns {Promise<number | null>}
 */
async function resolvePlayStation2ConsoleId(apiKey) {
  const data = await httpsGetJson(`${RA_API}API_GetConsoleIDs.php?y=${encodeURIComponent(apiKey)}`);
  const rawList = Array.isArray(data)
    ? data
    : data && Array.isArray(data.Consoles)
      ? data.Consoles
      : data && Array.isArray(data.consoles)
        ? data.consoles
        : data && typeof data === "object"
          ? Object.values(data)
          : [];
  const list = rawList.filter((row) => row && typeof row === "object");
  for (const row of list) {
    const name = String(row.Name || row.name || "");
    if (/playstation\s*2/i.test(name)) {
      const id = row.ID != null ? Number(row.ID) : row.id != null ? Number(row.id) : NaN;
      if (Number.isFinite(id)) return id;
    }
  }
  return null;
}

/**
 * Carrega lista de jogos RA para um console (cache em disco 7 dias).
 * @param {string} userDataRoot
 * @param {number} consoleId
 * @param {string} apiKey
 * @returns {Promise<{ id: number, title: string }[]>}
 */
async function loadCachedGameList(userDataRoot, consoleId, apiKey) {
  const cachePath = path.join(userDataRoot, `ra-gamelist-console-${consoleId}.json`);
  const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
  try {
    const st = fs.statSync(cachePath);
    if (Date.now() - st.mtimeMs < maxAgeMs) {
      const raw = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      if (Array.isArray(raw.games)) return raw.games;
    }
  } catch (_) {}

  const url = `${RA_API}API_GetGameList.php?i=${consoleId}&y=${encodeURIComponent(apiKey)}`;
  const data = await httpsGetJson(url, { timeoutMs: 120000 });
  if (data && typeof data === "object" && data.Error) {
    throw new Error(String(data.Error));
  }
  const games = [];
  const source = Array.isArray(data) ? data : data && typeof data === "object" ? Object.values(data) : [];
  for (const row of source) {
    const g = normalizeGameRow(row);
    if (g) games.push(g);
  }
  try {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(cachePath, JSON.stringify({ games, cachedAt: Date.now() }), "utf8");
  } catch (e) {
    console.warn("[RA] Não foi possível gravar cache da lista de jogos:", e.message);
  }
  return games;
}

/**
 * Normaliza título do arquivo para comparar com títulos RA.
 * @param {string} t
 */
function normalizeTitleKey(t) {
  return String(t || "")
    .toLowerCase()
    .replace(/\.(iso|cue|bin|img|chd|exe)$/i, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Escolhe o melhor jogo da lista RA pelo título aproximado.
 * @param {string} searchTitle
 * @param {{ id: number, title: string }[]} games
 * @returns {{ id: number, title: string } | null}
 */
function pickBestGameMatch(searchTitle, games) {
  const key = normalizeTitleKey(searchTitle);
  if (!key || !games.length) return null;
  let best = null;
  let bestScore = 0;
  for (const g of games) {
    const gt = normalizeTitleKey(g.title);
    if (!gt) continue;
    let score = 0;
    if (key === gt) score = 1000;
    else if (gt.includes(key) || key.includes(gt)) score = 400 + Math.min(key.length, gt.length);
    else {
      const ka = key.split(/\s+/).filter(Boolean);
      const kb = gt.split(/\s+/).filter(Boolean);
      let hits = 0;
      for (const a of ka) {
        if (a.length < 3) continue;
        if (kb.some((b) => b.includes(a) || a.includes(b))) hits++;
      }
      score = hits * 50;
    }
    if (score > bestScore) {
      bestScore = score;
      best = g;
    }
  }
  return bestScore >= 50 ? best : null;
}

/**
 * @param {number} gameId
 * @param {string} apiKey
 * @returns {Promise<string | null>}
 */
async function fetchBoxArtUrl(gameId, apiKey) {
  const data = await httpsGetJson(
    `${RA_API}API_GetGameExtended.php?i=${gameId}&y=${encodeURIComponent(apiKey)}`
  );
  const rel = data.ImageBoxArt || data.imageBoxArt || data.ImageTitle || data.imageTitle || null;
  return toMediaUrl(rel);
}

/**
 * Resolve URL de capa via RetroAchievements (lista PS2 em cache).
 * @param {string} userDataRoot
 * @param {string} displayTitle — nome do arquivo ou título
 * @param {string} apiKey
 * @returns {Promise<string | null>}
 */
async function resolveCoverForTitle(userDataRoot, displayTitle, apiKey) {
  if (!apiKey || !displayTitle) return null;
  const consoleId = await resolvePlayStation2ConsoleId(apiKey);
  if (!consoleId) return null;
  const games = await loadCachedGameList(userDataRoot, consoleId, apiKey);
  const pick = pickBestGameMatch(displayTitle, games);
  if (!pick) return null;
  return fetchBoxArtUrl(pick.id, apiKey);
}

/**
 * Conquistas recentes desbloqueadas (dados reais do site).
 * @param {string} username
 * @param {string} apiKey
 * @param {number} minutes
 * @returns {Promise<any[]>}
 */
async function fetchUserRecentAchievements(username, apiKey, minutes = 10080) {
  if (!username || !apiKey) return [];
  const url = `${RA_API}API_GetUserRecentAchievements.php?u=${encodeURIComponent(
    username
  )}&y=${encodeURIComponent(apiKey)}&m=${minutes}`;
  const data = await httpsGetJson(url);
  if (data && typeof data === "object" && data.Error) {
    throw new Error(String(data.Error));
  }
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const vals = Object.values(data);
    if (vals.length && typeof vals[0] === "object") return vals;
  }
  return [];
}

module.exports = {
  httpsGetJson,
  toMediaUrl,
  resolveCoverForTitle,
  fetchUserRecentAchievements,
};
