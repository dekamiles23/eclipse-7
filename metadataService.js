/**
 * metadataService.js — Busca metadados via RAWG, TheGamesDB e IGDB.
 * Suporta API keys configuráveis, normalização robusta e fallback automático entre APIs.
 */

const https = require("https");
const http  = require("http");

// ===== FETCH COM TIMEOUT E LOG =====
/**
 * @param {string} url
 * @param {{ headers?: object, method?: string, body?: string, timeout?: number }} [opts]
 * @returns {Promise<{ statusCode: number, data: any }>}
 */
function fetchJson(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith("https") ? https : http;
    const options = {
      method: opts.method || "GET",
      headers: { "User-Agent": "Eclipse7-Launcher/1.0", ...opts.headers },
      timeout: opts.timeout || 10000,
    };

    const req = proto.request(url, options, (res) => {
      let raw = "";
      res.on("data", (c) => (raw += c));
      res.on("end", () => {
        console.log(`[metadata] ${options.method} ${url.substring(0, 80)} → ${res.statusCode}`);
        if (res.statusCode === 401) { reject(new Error(`AUTH_ERROR:${res.statusCode}`)); return; }
        if (res.statusCode === 403) { reject(new Error(`AUTH_ERROR:${res.statusCode}`)); return; }
        if (res.statusCode === 429) { reject(new Error("RATE_LIMIT")); return; }
        if (res.statusCode >= 400)  { reject(new Error(`HTTP_ERROR:${res.statusCode}`)); return; }
        try { resolve({ statusCode: res.statusCode, data: JSON.parse(raw) }); }
        catch (_) { reject(new Error("PARSE_ERROR")); }
      });
    });

    req.on("error", (e) => reject(new Error(`NETWORK_ERROR: ${e.message}`)));
    req.on("timeout", () => { req.destroy(); reject(new Error("TIMEOUT")); });

    if (opts.body) req.write(opts.body);
    req.end();
  });
}

// ===== NORMALIZAÇÃO ROBUSTA =====
/**
 * Normaliza nome de jogo/arquivo para busca.
 * Trata: extensões, [tags], (tags), versões, sufixos comuns, CamelCase sem espaço.
 * @param {string} raw
 * @returns {string}
 */
function normalizeName(raw) {
  if (!raw || typeof raw !== "string") return "";

  const SUFFIXES = /\b(final|demo|beta|alpha|repack|goty|deluxe|complete|edition|remastered|hd|4k|dx|usa|eur|jpn|pal|ntsc|multi\d?|disc\s?\d|cd\s?\d|dvd\s?\d)\b/gi;
  // Remove sufixos de idioma comuns em ROMs (PT BR, PT-BR, EN, etc.) mas NÃO remove palavras do título
  const LANG_TAGS = /\b(pt[\s-]?br|pt[\s-]?pt|en[\s-]?us|en[\s-]?uk|es[\s-]?es|fr[\s-]?fr)\b/gi;

  let name = raw
    .replace(/\.[a-zA-Z0-9]{1,5}$/, "")         // remove extensão
    .replace(/[\[\(][^\]\)]*[\]\)]/g, " ")       // remove [tags] e (tags)
    .replace(/\b(v|ver)[\s.]?\d[\d.]*\b/gi, " ") // remove v1.0, ver2
    .replace(LANG_TAGS, " ")                     // remove tags de idioma
    .replace(SUFFIXES, " ")                      // remove sufixos (1ª passagem)
    .replace(/([a-z])([A-Z])/g, "$1 $2")         // CamelCase → Camel Case
    .replace(/[-_]+/g, " ")                      // troca _ e - por espaço
    .replace(SUFFIXES, " ")                      // remove sufixos (2ª passagem)
    .replace(/\s{2,}/g, " ")                     // colapsa espaços duplos
    .trim();

  return name.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Calcula similaridade entre dois títulos (0 a 1).
 * Usado para escolher o melhor resultado entre os retornados pelas APIs.
 */
function titleSimilarity(a, b) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  const na = norm(a);
  const nb = norm(b);
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.9;
  // Jaccard por palavras
  const wa = new Set(na.split(" "));
  const wb = new Set(nb.split(" "));
  const intersection = [...wa].filter(w => wb.has(w)).length;
  const union = new Set([...wa, ...wb]).size;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Escolhe o melhor resultado de uma lista com base na similaridade com o nome buscado.
 * @param {Array} results
 * @param {string} searchName
 * @returns {object|null}
 */
function pickBestResult(results, searchName) {
  if (!results.length) return null;
  if (results.length === 1) return results[0];
  let best = results[0];
  let bestScore = titleSimilarity(results[0].title, searchName);
  for (let i = 1; i < results.length; i++) {
    const score = titleSimilarity(results[i].title, searchName);
    if (score > bestScore) { bestScore = score; best = results[i]; }
  }
  console.log(`[metadata] Melhor resultado: "${best.title}" (score=${bestScore.toFixed(2)}) para "${searchName}"`);
  return best;
}

// ===== ARMAZENAMENTO DE API KEYS =====
// As keys são passadas pelo main.js via parâmetro — não ficam hardcoded aqui.
// Estrutura: { rawg?: string, tgdb?: string, igdbClientId?: string, igdbClientSecret?: string }
let _apiKeys = {};

/** @param {{ rawg?: string, tgdb?: string, igdbClientId?: string, igdbClientSecret?: string }} keys */
function setApiKeys(keys) {
  _apiKeys = { ..._apiKeys, ...keys };
  _igdbToken = null; // invalida token IGDB ao trocar keys
  console.log("[metadata] API keys atualizadas:", Object.keys(keys).filter(k => keys[k]).join(", ") || "(nenhuma)");
}

function getApiKeys() { return { ..._apiKeys }; }

// ===== RAWG =====
/**
 * @param {string} name
 * @param {number} [limit=5]
 */
async function searchRawg(name, limit = 5) {
  const key = _apiKeys.rawg;
  if (!key) {
    console.log("[metadata] RAWG: sem API key configurada, pulando.");
    return [];
  }

  try {
    const q = encodeURIComponent(name);
    const url = `https://api.rawg.io/api/games?key=${key}&search=${q}&page_size=${limit}&search_precise=true`;
    const { data } = await fetchJson(url);

    if (!data?.results?.length) {
      console.log("[metadata] RAWG: nenhum resultado para", name);
      return [];
    }

    console.log(`[metadata] RAWG: ${data.results.length} resultado(s) para "${name}"`);
    return data.results.map((g) => ({
      source: "rawg",
      id: String(g.id),
      title: g.name || name,
      cover: g.background_image || null,
      description: null,
      genre: g.genres?.map((x) => x.name).join(", ") || "",
      releaseDate: g.released || "",
      rating: g.rating ? String(g.rating) : "",
      platform: g.platforms?.map((p) => p.platform.name).join(", ") || "",
      rawgSlug: g.slug || null,
    }));
  } catch (err) {
    if (err.message.startsWith("AUTH_ERROR")) {
      console.error("[metadata] RAWG: API key inválida ou expirada.");
    } else {
      console.error("[metadata] RAWG erro:", err.message);
    }
    return [];
  }
}

async function getRawgDetails(slug) {
  const key = _apiKeys.rawg;
  if (!key || !slug) return {};
  try {
    const { data } = await fetchJson(`https://api.rawg.io/api/games/${slug}?key=${key}`);
    return {
      description: data.description_raw || data.description || null,
      cover: data.background_image || null,
      genre: data.genres?.map((x) => x.name).join(", ") || "",
      releaseDate: data.released || "",
      rating: data.rating ? String(data.rating) : "",
      platform: data.platforms?.map((p) => p.platform.name).join(", ") || "",
    };
  } catch (_) { return {}; }
}

// ===== THEGAMESDB =====
const TGDB_BASE = "https://api.thegamesdb.net/v1";

async function searchTgdb(name, limit = 5) {
  const key = _apiKeys.tgdb;
  if (!key) {
    console.log("[metadata] TGDB: sem API key configurada, pulando.");
    return [];
  }

  try {
    const q = encodeURIComponent(name);
    const url = `${TGDB_BASE}/Games/ByGameName?apikey=${key}&name=${q}&fields=id,game_title,release_date,genres,overview,rating&limit=${limit}`;
    const { data: res } = await fetchJson(url);

    const games = res?.data?.games;
    if (!games?.length) {
      console.log("[metadata] TGDB: nenhum resultado para", name);
      return [];
    }

    console.log(`[metadata] TGDB: ${games.length} resultado(s) para "${name}"`);

    // Busca imagens em lote
    const ids = games.slice(0, limit).map((g) => g.id).join(",");
    let imageMap = {};
    try {
      const { data: imgRes } = await fetchJson(`${TGDB_BASE}/Games/Images?apikey=${key}&games_id=${ids}&filter[type]=boxart`);
      const baseUrl = imgRes?.data?.base_url?.original || "https://cdn.thegamesdb.net/images/original/";
      const images = imgRes?.data?.images || {};
      for (const [gid, imgs] of Object.entries(images)) {
        const front = Array.isArray(imgs) ? (imgs.find((i) => i.side === "front") || imgs[0]) : null;
        if (front?.filename) imageMap[gid] = `${baseUrl}${front.filename}`;
      }
    } catch (_) {}

    // Busca nomes de gêneros (cache simples)
    let genreMap = {};
    try {
      const { data: genreRes } = await fetchJson(`${TGDB_BASE}/Genres?apikey=${key}`);
      const genres = genreRes?.data?.genres || {};
      for (const [id, g] of Object.entries(genres)) genreMap[id] = g.name;
    } catch (_) {}

    return games.slice(0, limit).map((g) => ({
      source: "tgdb",
      id: String(g.id),
      title: g.game_title || name,
      cover: imageMap[String(g.id)] || null,
      description: g.overview || null,
      genre: Array.isArray(g.genres) ? g.genres.map((id) => genreMap[id] || "").filter(Boolean).join(", ") : "",
      releaseDate: g.release_date || "",
      rating: g.rating || "",
      platform: "",
    }));
  } catch (err) {
    if (err.message.startsWith("AUTH_ERROR")) {
      console.error("[metadata] TGDB: API key inválida.");
    } else {
      console.error("[metadata] TGDB erro:", err.message);
    }
    return [];
  }
}

// ===== IGDB =====
const IGDB_BASE = "https://api.igdb.com/v4";
let _igdbToken = null;
let _igdbTokenExpiry = 0;

async function getIgdbToken() {
  const clientId = _apiKeys.igdbClientId;
  const clientSecret = _apiKeys.igdbClientSecret;
  if (!clientId || !clientSecret) return null;

  // Reutiliza token válido
  if (_igdbToken && Date.now() < _igdbTokenExpiry) return _igdbToken;

  try {
    const url = `https://id.twitch.tv/oauth2/token?client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`;
    const { data } = await fetchJson(url, { method: "POST" });
    if (!data?.access_token) throw new Error("Token não retornado");
    _igdbToken = data.access_token;
    _igdbTokenExpiry = Date.now() + (data.expires_in - 300) * 1000; // 5min de margem
    console.log("[metadata] IGDB: token obtido com sucesso.");
    return _igdbToken;
  } catch (err) {
    console.error("[metadata] IGDB: falha ao obter token —", err.message);
    return null;
  }
}

async function searchIgdb(name, limit = 5, platformId = null) {
  const clientId = _apiKeys.igdbClientId;
  if (!clientId || !_apiKeys.igdbClientSecret) {
    console.log("[metadata] IGDB: sem credenciais configuradas, pulando.");
    return [];
  }

  const token = await getIgdbToken();
  if (!token) return [];

  try {
    const platformFilter = platformId ? `where platforms = (${platformId});` : "";
    const body = `search "${name}"; fields name,cover.url,summary,genres.name,first_release_date,rating,age_ratings.name,platforms.name,involved_companies.company.name,involved_companies.developer; ${platformFilter} limit ${limit};`;
    const { data } = await fetchJson(`${IGDB_BASE}/games`, {
      method: "POST",
      headers: {
        "Client-ID": clientId,
        "Authorization": `Bearer ${token}`,
        "Content-Type": "text/plain",
      },
      body,
    });

    if (!Array.isArray(data) || !data.length) {
      console.log("[metadata] IGDB: nenhum resultado para", name);
      return [];
    }

    console.log(`[metadata] IGDB: ${data.length} resultado(s) para "${name}"`);
    return data.map((g) => {
      // IGDB retorna cover.url como //images.igdb.com/... (sem protocolo)
      let cover = g.cover?.url || null;
      if (cover && cover.startsWith("//")) cover = "https:" + cover;
      if (cover) cover = cover.replace("t_thumb", "t_cover_big"); // imagem maior

      const releaseDate = g.first_release_date
        ? new Date(g.first_release_date * 1000).toISOString().split("T")[0]
        : "";

      return {
        source: "igdb",
        id: String(g.id),
        title: g.name || name,
        cover,
        description: g.summary || null,
        genre: Array.isArray(g.genres) ? g.genres.map((x) => x.name).join(", ") : "",
        releaseDate,
        rating: g.rating ? (g.rating / 10).toFixed(1) : "",
        ageRating: Array.isArray(g.age_ratings) ? g.age_ratings.map(item => item.name).filter(Boolean).join(", ") : "",
        platform: Array.isArray(g.platforms) ? g.platforms.map((p) => p.name).join(", ") : "",
        developer: Array.isArray(g.involved_companies)
          ? g.involved_companies.filter(c => c.developer).map(c => c.company?.name).filter(Boolean).join(", ")
          : "",
      };
    });
  } catch (err) {
    if (err.message.startsWith("AUTH_ERROR")) {
      _igdbToken = null; // invalida token
      console.error("[metadata] IGDB: token inválido, será renovado na próxima busca.");
    } else {
      console.error("[metadata] IGDB erro:", err.message);
    }
    return [];
  }
}

// ===== BUSCA COMBINADA COM FALLBACK =====
/**
 * Busca em todas as APIs configuradas, combina e deduplica.
 * Ordem: IGDB → RAWG → TGDB (IGDB tem dados mais ricos).
 * @param {string} rawName
 * @returns {Promise<{ results: Array, normalized: string, sources: string[] }>}
 */
async function searchMetadata(rawName, platformId = null) {
  const normalized = normalizeName(rawName);
  if (!normalized) return { results: [], normalized: "", sources: [] };

  console.log(`[metadata] Buscando: "${rawName}" → normalizado: "${normalized}"${platformId ? ` (plataforma: ${platformId})` : ""}`);

  const [igdbRes, rawgRes, tgdbRes] = await Promise.allSettled([
    searchIgdb(normalized, 5, platformId),
    searchRawg(normalized, 5),
    searchTgdb(normalized, 5),
  ]);

  const igdb = igdbRes.status === "fulfilled" ? igdbRes.value : [];
  const rawg = rawgRes.status === "fulfilled" ? rawgRes.value : [];
  const tgdb = tgdbRes.status === "fulfilled" ? tgdbRes.value : [];

  const sources = [];
  if (igdb.length) sources.push("IGDB");
  if (rawg.length) sources.push("RAWG");
  if (tgdb.length) sources.push("TGDB");

  // Combina: IGDB primeiro (dados mais ricos), depois RAWG, depois TGDB
  const seen = new Set();
  const combined = [];
  for (const item of [...igdb, ...rawg, ...tgdb]) {
    const key = item.title.toLowerCase().trim();
    if (!seen.has(key)) {
      seen.add(key);
      combined.push(item);
    }
  }

  console.log(`[metadata] Total combinado: ${combined.length} resultado(s) de [${sources.join(", ") || "nenhuma API"}]`);
  return { results: combined.slice(0, 8), normalized, sources };
}

/**
 * Busca detalhes completos de um item selecionado.
 */
async function fetchDetails(item) {
  if (item.source === "rawg" && item.rawgSlug) {
    const details = await getRawgDetails(item.rawgSlug);
    // Só sobrescreve campos que vieram preenchidos
    const merged = { ...item };
    if (details.cover)       merged.cover       = details.cover;
    if (details.description) merged.description = details.description;
    if (details.genre)       merged.genre       = details.genre;
    if (details.releaseDate) merged.releaseDate  = details.releaseDate;
    if (details.rating)      merged.rating       = details.rating;
    if (details.ageRating)   merged.ageRating   = details.ageRating;
    if (details.platform)    merged.platform     = details.platform;
    return merged;
  }
  return item;
}

/**
 * Valida se uma API key está funcionando.
 * @param {"rawg"|"tgdb"|"igdb"} api
 * @param {{ rawg?: string, tgdb?: string, igdbClientId?: string, igdbClientSecret?: string }} keys
 */
async function validateApiKey(api, keys) {
  const saved = { ..._apiKeys };
  setApiKeys(keys);

  try {
    let results = [];
    if (api === "rawg")  results = await searchRawg("Resident Evil", 1);
    if (api === "tgdb")  results = await searchTgdb("Resident Evil", 1);
    if (api === "igdb")  results = await searchIgdb("Resident Evil", 1);
    setApiKeys(saved);
    return { ok: results.length > 0, found: results.length };
  } catch (err) {
    setApiKeys(saved);
    return { ok: false, error: err.message };
  }
}

module.exports = { normalizeName, titleSimilarity, pickBestResult, searchMetadata, fetchDetails, setApiKeys, getApiKeys, validateApiKey };
