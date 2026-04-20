/**
 * Capas PS2 no estilo PCSX2 / xlenore (GitHub raw).
 * Repositório: https://github.com/xlenore/ps2-covers
 */

const fs = require("fs");
const path = require("path");
const https = require("https");

const XLENDORE_BASE =
  "https://raw.githubusercontent.com/xlenore/ps2-covers/main/covers/default/";

/**
 * @param {string} serial
 */
function normalizeSerial(serial) {
  if (!serial || typeof serial !== "string") return "";
  return serial.trim().toUpperCase().replace(/_/g, "-").replace(/\s+/g, "");
}

/**
 * Tenta extrair serial regional (SLUS-20947, SCUS-974.72, etc.) do nome do arquivo.
 * @param {string} basenameWithExt
 */
function guessSerialFromBasename(basenameWithExt) {
  const base = path.basename(String(basenameWithExt || ""), path.extname(basenameWithExt || ""));
  const upper = base.toUpperCase();

  const inBrackets = upper.match(
    /\[\s*((?:SLUS|SCUS|SLES|SCES|SLPM|SLPS|PBPX|SLKA|SLAJ|TCES|TPES|SCAJ|SCPS|SLAJ|NPED|NPUD|NPEE|NPJB|NPJH)[-_]?\d{3,5}(?:[._]\d{1,3})?)\s*\]/
  );
  if (inBrackets) {
    const s = normalizeSerial(inBrackets[1].replace(/_/g, "-"));
    if (s.length >= 8) return s;
  }

  const loose = upper.match(
    /\b((?:SLUS|SCUS|SLES|SCES|SLPM|SLPS|PBPX|SLKA|SCAJ|SCPS|NPED|NPUD|NPEE|NPJB|NPJH)[-_]?\d{3,5}(?:[._]\d{1,3})?)\b/
  );
  if (loose) {
    let s = loose[1].replace(/_/g, "-");
    s = s.replace(/^([A-Z]{4})-?(\d{3})(\d{2})$/, "$1-$2$3");
    return normalizeSerial(s);
  }
  return "";
}

/**
 * URL pública da capa (sem baixar).
 * @param {string} serial
 */
function xlenoreCoverUrl(serial) {
  const s = normalizeSerial(serial);
  if (!s) return null;
  return `${XLENDORE_BASE}${encodeURIComponent(s)}.jpg`;
}

/**
 * Baixa imagem HTTPS para disco.
 * @param {string} url
 * @param {string} destPath
 * @returns {Promise<boolean>}
 */
function downloadBinary(url, destPath) {
  return new Promise((resolve) => {
    const file = fs.createWriteStream(destPath);
    https
      .get(
        url,
        {
          headers: { "User-Agent": "SAGILE-Electron/1.0" },
        },
        (res) => {
          if (res.statusCode === 301 || res.statusCode === 302) {
            const loc = res.headers.location;
            file.close();
            try {
              fs.unlinkSync(destPath);
            } catch (_) {}
            if (loc) {
              downloadBinary(loc, destPath).then(resolve);
              return;
            }
            resolve(false);
            return;
          }
          if (res.statusCode !== 200) {
            file.close();
            try {
              fs.unlinkSync(destPath);
            } catch (_) {}
            resolve(false);
            return;
          }
          res.pipe(file);
          file.on("finish", () => {
            file.close();
            try {
              const st = fs.statSync(destPath);
              resolve(st.size > 500);
            } catch (_) {
              resolve(false);
            }
          });
        }
      )
      .on("error", () => {
        try {
          file.close();
          fs.unlinkSync(destPath);
        } catch (_) {}
        resolve(false);
      });
    file.on("error", () => resolve(false));
  });
}

/**
 * Baixa capa xlenore para pasta local do app e devolve caminho absoluto se OK.
 * @param {string} userDataRoot
 * @param {string} serial
 * @returns {Promise<string | null>}
 */
async function downloadSerialCoverToUserData(userDataRoot, serial) {
  const s = normalizeSerial(serial);
  if (!s) return null;
  const dir = path.join(userDataRoot, "ps2-covers-local");
  fs.mkdirSync(dir, { recursive: true });
  const safe = s.replace(/[^a-zA-Z0-9._-]/g, "_");
  const dest = path.join(dir, `${safe}.jpg`);
  if (fs.existsSync(dest)) {
    const st = fs.statSync(dest);
    if (st.size > 500) return dest;
  }
  const url = xlenoreCoverUrl(s);
  if (!url) return null;
  const ok = await downloadBinary(url, dest);
  return ok ? dest : null;
}

module.exports = {
  normalizeSerial,
  guessSerialFromBasename,
  xlenoreCoverUrl,
  downloadSerialCoverToUserData,
};
