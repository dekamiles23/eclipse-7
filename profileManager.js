/**
 * profileManager.js — Gerencia perfis locais isolados.
 * Cada perfil tem sua própria pasta em: <userData>/profiles/<profileId>/
 * O arquivo de índice fica em: <userData>/profiles/index.json
 */

const fs   = require("fs");
const path = require("path");
const crypto = require("crypto");

const PROFILES_DIR  = "profiles";
const INDEX_FILE    = "index.json";
const PROFILE_DATA  = "sagile-app-data.json";

/** @typedef {{ id: string, name: string, avatar: string, createdAt: number, lastUsed: number }} ProfileEntry */
/** @typedef {{ version: number, activeProfileId: string | null, profiles: ProfileEntry[] }} ProfileIndex */

// ===== HELPERS =====

/** @param {string} userDataRoot */
function profilesDir(userDataRoot) {
  return path.join(userDataRoot, PROFILES_DIR);
}

/** @param {string} userDataRoot */
function indexPath(userDataRoot) {
  return path.join(profilesDir(userDataRoot), INDEX_FILE);
}

/** @param {string} userDataRoot @param {string} profileId */
function profileDir(userDataRoot, profileId) {
  return path.join(profilesDir(userDataRoot), profileId);
}

// ===== ÍNDICE =====

/** @param {string} userDataRoot @returns {ProfileIndex} */
function loadIndex(userDataRoot) {
  const fp = indexPath(userDataRoot);
  try {
    if (fs.existsSync(fp)) {
      const raw = fs.readFileSync(fp, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.profiles)) return parsed;
    }
  } catch (_) {}
  return { version: 1, activeProfileId: null, profiles: [] };
}

/** @param {string} userDataRoot @param {ProfileIndex} index */
function saveIndex(userDataRoot, index) {
  const dir = profilesDir(userDataRoot);
  fs.mkdirSync(dir, { recursive: true });
  const fp = indexPath(userDataRoot);
  const tmp = fp + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(index, null, 2), "utf8");
  try { fs.renameSync(tmp, fp); }
  catch (_) { try { fs.unlinkSync(fp); } catch (__) {} fs.renameSync(tmp, fp); }
}

// ===== API PÚBLICA =====

/**
 * Lista todos os perfis.
 * @param {string} userDataRoot
 * @returns {{ profiles: ProfileEntry[], activeProfileId: string | null }}
 */
function listProfiles(userDataRoot) {
  const index = loadIndex(userDataRoot);
  return { profiles: index.profiles, activeProfileId: index.activeProfileId };
}

/**
 * Cria um novo perfil.
 * @param {string} userDataRoot
 * @param {{ name: string, avatar?: string }} opts
 * @returns {ProfileEntry}
 */
function createProfile(userDataRoot, { name, avatar = "🎮" }) {
  if (!name || typeof name !== "string" || !name.trim()) {
    throw new Error("Nome do perfil inválido.");
  }
  const index = loadIndex(userDataRoot);

  // Verifica nome duplicado
  const nameTrimmed = name.trim();
  if (index.profiles.some(p => p.name.toLowerCase() === nameTrimmed.toLowerCase())) {
    throw new Error(`Já existe um perfil com o nome "${nameTrimmed}".`);
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  const entry = { id, name: nameTrimmed, avatar, createdAt: now, lastUsed: now };

  // Cria pasta do perfil
  const dir = profileDir(userDataRoot, id);
  fs.mkdirSync(dir, { recursive: true });

  index.profiles.push(entry);

  // Se for o primeiro perfil, já define como ativo
  if (index.profiles.length === 1) {
    index.activeProfileId = id;
  }

  saveIndex(userDataRoot, index);
  return entry;
}

/**
 * Define o perfil ativo e atualiza lastUsed.
 * @param {string} userDataRoot
 * @param {string} profileId
 * @returns {ProfileEntry}
 */
function setActiveProfile(userDataRoot, profileId) {
  const index = loadIndex(userDataRoot);
  const profile = index.profiles.find(p => p.id === profileId);
  if (!profile) throw new Error("Perfil não encontrado.");
  profile.lastUsed = Date.now();
  index.activeProfileId = profileId;
  saveIndex(userDataRoot, index);
  return profile;
}

/**
 * Retorna o perfil ativo atual.
 * @param {string} userDataRoot
 * @returns {ProfileEntry | null}
 */
function getActiveProfile(userDataRoot) {
  const index = loadIndex(userDataRoot);
  if (!index.activeProfileId) return null;
  return index.profiles.find(p => p.id === index.activeProfileId) || null;
}

/**
 * Retorna o caminho de dados do perfil ativo (usado como userDataPath em todos os IPCs).
 * @param {string} userDataRoot
 * @returns {string}
 */
function getActiveProfileDataPath(userDataRoot) {
  const index = loadIndex(userDataRoot);
  if (!index.activeProfileId) return userDataRoot; // fallback: raiz
  return profileDir(userDataRoot, index.activeProfileId);
}

/**
 * Renomeia um perfil.
 * @param {string} userDataRoot
 * @param {string} profileId
 * @param {string} newName
 */
function renameProfile(userDataRoot, profileId, newName) {
  if (!newName || !newName.trim()) throw new Error("Nome inválido.");
  const index = loadIndex(userDataRoot);
  const profile = index.profiles.find(p => p.id === profileId);
  if (!profile) throw new Error("Perfil não encontrado.");
  const trimmed = newName.trim();
  if (index.profiles.some(p => p.id !== profileId && p.name.toLowerCase() === trimmed.toLowerCase())) {
    throw new Error(`Já existe um perfil com o nome "${trimmed}".`);
  }
  profile.name = trimmed;
  saveIndex(userDataRoot, index);
  return profile;
}

/**
 * Atualiza o avatar de um perfil.
 * @param {string} userDataRoot
 * @param {string} profileId
 * @param {string} avatar
 */
function updateProfileAvatar(userDataRoot, profileId, avatar) {
  const index = loadIndex(userDataRoot);
  const profile = index.profiles.find(p => p.id === profileId);
  if (!profile) throw new Error("Perfil não encontrado.");
  profile.avatar = avatar || "🎮";
  saveIndex(userDataRoot, index);
  return profile;
}

/**
 * Deleta um perfil e seus dados.
 * @param {string} userDataRoot
 * @param {string} profileId
 */
function deleteProfile(userDataRoot, profileId) {
  const index = loadIndex(userDataRoot);
  const idx = index.profiles.findIndex(p => p.id === profileId);
  if (idx === -1) throw new Error("Perfil não encontrado.");
  if (index.profiles.length === 1) throw new Error("Não é possível deletar o único perfil.");

  // Remove pasta de dados
  const dir = profileDir(userDataRoot, profileId);
  try {
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  } catch (e) {
    console.warn("[profileManager] Erro ao deletar pasta do perfil:", e.message);
  }

  index.profiles.splice(idx, 1);

  // Se era o ativo, muda para o mais recente
  if (index.activeProfileId === profileId) {
    const sorted = [...index.profiles].sort((a, b) => b.lastUsed - a.lastUsed);
    index.activeProfileId = sorted[0]?.id || null;
  }

  saveIndex(userDataRoot, index);
  return { activeProfileId: index.activeProfileId };
}

module.exports = {
  profileDir,
  listProfiles,
  createProfile,
  setActiveProfile,
  getActiveProfile,
  getActiveProfileDataPath,
  renameProfile,
  updateProfileAvatar,
  deleteProfile,
};
