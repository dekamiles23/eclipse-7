/**
 * supabaseAuth.js - Módulo de autenticação Supabase para Eclipse-7
 * Processo principal - usa safeStorage para proteger tokens
 * Usa API REST diretamente para evitar problemas com WebSocket no Node.js
 */

const https = require('https');
const http = require('http');
const { URL } = require('url');
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = require('./supabaseConnection');
const crypto = require('crypto');

const API_URL = SUPABASE_URL.replace(/\/$/, '');
const API_KEY = SUPABASE_PUBLISHABLE_KEY;

// Chave para armazenamento
const SESSION_KEY = 'eclipse7_supabase_session';
const USER_DATA_KEY = 'eclipse7_supabase_user';

/**
 * Gera código de amigo a partir do ID do usuário
 */
function generateFriendCode(userId) {
  const hex = crypto.createHash('sha256').update(userId).digest('hex').slice(0, 12).toUpperCase();
  return `E7-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8)}`;
}

/**
 * Sincroniza perfil do usuário com o Supabase (cria ou atualiza)
 */


async function syncUserProfile(accessToken, user) {
  if (!accessToken || !user?.id) {
    throw new Error('Não foi possível sincronizar o perfil: usuário ou sessão inválida.');
  }

  const userId = user.id;
  const nickname =
    user.user_metadata?.nickname ||
    user.user_metadata?.full_name ||
    user.email?.split('@')[0] ||
    'Jogador';

  const avatarUrl =
    user.user_metadata?.avatar_url ||
    user.user_metadata?.picture ||
    null;

  const generatedCode = generateFriendCode(userId);

  // Lê o perfil pelo ID autenticado, sem trocar um código já existente.
  const existingProfiles = await makeRequest(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,friend_code`,
    'GET',
    null,
    accessToken
  );

  if (!Array.isArray(existingProfiles)) {
    throw new Error('Não foi possível verificar o perfil online.');
  }

  const existing = existingProfiles[0] || null;
  const expectedCode = existing?.friend_code || generatedCode;
  let savedProfile = null;

  if (existing) {
    const patch = {
      nickname,
      avatar_url: avatarUrl
    };

    // Preenche apenas códigos ausentes; nunca substitui um código existente.
    if (!existing.friend_code) patch.friend_code = generatedCode;

    const updated = await makeRequest(
      `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,friend_code`,
      'PATCH',
      patch,
      accessToken,
      'return=representation'
    );
    savedProfile = Array.isArray(updated) ? updated[0] : updated;
  } else {
    const created = await makeRequest(
      '/rest/v1/profiles?select=id,friend_code',
      'POST',
      {
        id: userId,
        nickname,
        friend_code: generatedCode,
        avatar_url: avatarUrl
      },
      accessToken,
      'return=representation'
    );
    savedProfile = Array.isArray(created) ? created[0] : created;
  }

  if (
    savedProfile?.id !== userId ||
    savedProfile?.friend_code !== expectedCode
  ) {
    throw new Error('Não foi possível confirmar a sincronização do perfil online.');
  }

  console.log('[supabaseAuth] Perfil sincronizado:', userId);

  return {
    ok: true,
    id: userId,
    friendCode: savedProfile.friend_code
  };
}

function makeRequest(path, method = 'GET', body = null, accessToken = null, prefer = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, API_URL);
    const isHttps = url.protocol === 'https:';
    const client = isHttps ? https : http;

    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: method,
      headers: {
        'apikey': API_KEY,
        'Content-Type': 'application/json',
      }
    };

    if (accessToken) {
      options.headers['Authorization'] = `Bearer ${accessToken}`;
    }

    if (prefer) {
      options.headers['Prefer'] = prefer;
    }

    if (body) {
      options.headers['Content-Length'] = Buffer.byteLength(JSON.stringify(body));
    }

    const req = client.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
let parsed = null;

try {
  parsed = data ? JSON.parse(data) : null;
} catch (_) {
  parsed = data;
}

if (res.statusCode >= 200 && res.statusCode < 300) {
  resolve(parsed);
} else {
  const message =
    parsed?.message ||
    parsed?.error_description ||
    parsed?.error ||
    parsed?.hint ||
    `HTTP ${res.statusCode}`;

  const error = new Error(message);
  error.status = res.statusCode;
  error.code = parsed?.code;
  reject(error);
}
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }

    req.end();
  });
}

/**
 * Codifica dados usando base64 (sem criptografia safeStorage)
 */
function encryptData(data) {
  try {
    const json = JSON.stringify(data);
    return Buffer.from(json, 'utf8').toString('base64');
  } catch (err) {
    console.error('[supabaseAuth] Erro ao codificar:', err.message);
    return null;
  }
}

/**
 * Decodifica dados usando base64
 */
function decryptData(encrypted) {
  try {
    if (!encrypted) return null;
    const buffer = Buffer.from(encrypted, 'base64');
    return JSON.parse(buffer.toString('utf8'));
  } catch (err) {
    console.error('[supabaseAuth] Erro ao decodificar:', err.message);
    return null;
  }
}

/**
 * Salva sessão de forma segura
 */
function saveSession(session) {
  try {
    const encrypted = encryptData(session);
    if (encrypted) {
      return { ok: true, encrypted };
    }
    return { ok: false, error: 'Falha ao criptografar sessão' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Carrega sessão de forma segura
 */
function loadSession(encrypted) {
  try {
    return decryptData(encrypted);
  } catch (err) {
    console.error('[supabaseAuth] Erro ao carregar sessão:', err.message);
    return null;
  }
}

/**
 * Cadastro de novo usuário
 */
async function signUp(email, password, nickname) {
  try {
    // Validações locais
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'E-mail inválido.' };
    }
    if (!password || password.length < 6) {
      return { ok: false, error: 'A senha deve ter pelo menos 6 caracteres.' };
    }

    const result = await makeRequest('/auth/v1/signup', 'POST', {
      email,
      password,
      data: {
        nickname: nickname || email.split('@')[0]
      }
    });

    // Se confirmation for false, o usuário precisa confirmar o e-mail
    if (!result.access_token) {
      return { 
        ok: false, 
        error: 'Por favor, confirme seu e-mail antes de fazer login.',
        requiresEmailConfirmation: true 
      };
    }

    // Sessão criada imediatamente (sem confirmação de e-mail)
    const session = {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: result.expires_at,
      user: result.user
    };

    // Sincroniza perfil com Supabase (cria tabela profiles se não existir)
    await syncUserProfile(session.access_token, result.user);

    const encrypted = saveSession(session);

    return {
      ok: true,
      session: session,
      user: result.user,
      encryptedSession: encrypted.encrypted
    };
  } catch (err) {
    // Tratamento específico para erros comuns
    const errorMsg = err.message.toLowerCase();
    if (errorMsg.includes('already registered') || errorMsg.includes('already been registered')) {
      return { ok: false, error: 'Este e-mail já está cadastrado. Use a opção "Login".' };
    }
    if (errorMsg.includes('password') || errorMsg.includes('weak')) {
      return { ok: false, error: 'A senha é muito fraca. Use pelo menos 6 caracteres.' };
    }
    if (errorMsg.includes('email') || errorMsg.includes('invalid')) {
      return { ok: false, error: 'E-mail inválido.' };
    }
    return { ok: false, error: err.message };
  }
}

/**
 * Login com email e senha
 */
async function signIn(email, password) {
  try {
    console.log('[supabaseAuth] Iniciando signIn para:', email);
    const result = await makeRequest('/auth/v1/token?grant_type=password', 'POST', {
      email,
      password
    });

    console.log('[supabaseAuth] Login bem-sucedido, user ID:', result.user?.id);

    const session = {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: result.expires_at,
      user: result.user
    };

    // Sincroniza perfil com Supabase
    console.log('[supabaseAuth] Chamando syncUserProfile...');
    await syncUserProfile(session.access_token, result.user);

    const encrypted = saveSession(session);

    return {
      ok: true,
      session: session,
      user: result.user,
      encryptedSession: encrypted.encrypted
    };
  } catch (err) {
    console.error('[supabaseAuth] Erro no signIn:', err.message);
    return { ok: false, error: err.message };
  }
}

/**
 * Logout - encerra sessão
 */
async function signOut(accessToken) {
  try {
    if (!accessToken) {
      return { ok: false, error: 'Token de acesso não informado.' };
    }

    await makeRequest('/auth/v1/logout', 'POST', null, accessToken);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Logout usando a sessão salva pelo launcher.
 */
async function signOutSession(encryptedSession) {
  try {
    if (!encryptedSession) {
      return { ok: false, error: 'Nenhuma sessão encontrada.' };
    }

    const sessionData = loadSession(encryptedSession);

    if (!sessionData?.access_token) {
      return {
        ok: false,
        error: 'Não foi possível recuperar o token da sessão.'
      };
    }

    return await signOut(sessionData.access_token);
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Obtém sessão atual do Supabase
 */
async function getSession(accessToken) {
  try {
    if (!accessToken) {
      return { ok: true, session: null, user: null };
    }
    const result = await makeRequest('/auth/v1/user', 'GET', null, accessToken);
    return { ok: true, session: { access_token: accessToken, user: result }, user: result };
  } catch (err) {
    return { ok: false, error: err.message, status: err.status, code: err.code };
  }
}

function isAuthRejection(result) {
  const status = Number(result?.status);
  return [400, 401, 403].includes(status) ||
    /invalid.*(?:jwt|token)|jwt.*invalid|session.*expired|refresh token.*invalid/i.test(String(result?.error || ''));
}

async function refreshSession(refreshToken) {
  if (!refreshToken) return { ok: false, error: 'Sessão expirada ou inválida' };

  try {
    const result = await makeRequest(
      '/auth/v1/token?grant_type=refresh_token',
      'POST',
      { refresh_token: refreshToken }
    );

    if (!result?.access_token) return { ok: false, error: 'Sessão expirada ou inválida' };

    const expiresAt = result.expires_at || (
      result.expires_in != null && Number.isFinite(Number(result.expires_in))
        ? Math.floor(Date.now() / 1000) + Number(result.expires_in)
        : undefined
    );

    return {
      ok: true,
      session: {
        access_token: result.access_token,
        refresh_token: result.refresh_token || refreshToken,
        expires_at: expiresAt,
        user: result.user
      }
    };
  } catch (err) {
    return { ok: false, error: err.message, status: err.status, code: err.code };
  }
}

/**
 * Restaura sessão a partir de token armazenado
 */
async function restoreSession(encryptedSession) {
  let refreshedEncryptedSession = null;
  const withRefreshedSession = payload => refreshedEncryptedSession
    ? { ...payload, encryptedSession: refreshedEncryptedSession }
    : payload;

  try {
    if (!encryptedSession) {
      return { ok: false, error: 'Nenhuma sessão salva' };
    }

    let sessionData = loadSession(encryptedSession);
    if (!sessionData) {
      return { ok: false, error: 'Falha ao descriptografar sessão' };
    }
    if (!sessionData.access_token) {
      return { ok: false, error: 'Sessão expirada ou inválida' };
    }

    // Verifica o access token e renova a sessão quando ele expirar.
    let result = await getSession(sessionData.access_token);
    if (!result.ok) {
      if (!isAuthRejection(result)) {
        return withRefreshedSession({ ok: false, error: result.error });
      }
      if (!sessionData.refresh_token) {
        return withRefreshedSession({ ok: false, error: 'Sessão expirada ou inválida' });
      }

      const refreshed = await refreshSession(sessionData.refresh_token);
      if (!refreshed.ok) {
        return withRefreshedSession(isAuthRejection(refreshed)
          ? { ok: false, error: 'Sessão expirada ou inválida' }
          : { ok: false, error: refreshed.error });
      }

      sessionData = {
        ...sessionData,
        ...refreshed.session,
        refresh_token: refreshed.session.refresh_token || sessionData.refresh_token,
        user: refreshed.session.user || sessionData.user
      };

      const encrypted = saveSession(sessionData);
      if (!encrypted.ok) {
        return withRefreshedSession({ ok: false, error: encrypted.error || 'Falha ao salvar sessão renovada.' });
      }
      refreshedEncryptedSession = encrypted.encrypted;

      // Confirma o novo access token antes de usá-lo nas operações.
      result = await getSession(sessionData.access_token);
      if (!result.ok) {
        return withRefreshedSession(isAuthRejection(result)
          ? { ok: false, error: 'Sessão expirada ou inválida' }
          : { ok: false, error: result.error });
      }
      sessionData.user = result.user;
    }

    // Sincroniza perfil com Supabase ao restaurar sessão
    console.log('[supabaseAuth] Sincronizando perfil ao restaurar sessão...');
    await syncUserProfile(sessionData.access_token, result.user);

    return withRefreshedSession({ ok: true, session: sessionData, user: result.user });
  } catch (err) {
    return withRefreshedSession({ ok: false, error: err.message });
  }
}

/**
 * Verifica se há uma sessão válida (para uso ao iniciar o app)
 */
async function checkAuthStatus(encryptedSession) {
  if (!encryptedSession) {
    return { ok: false, authenticated: false };
  }

  const restoreResult = await restoreSession(encryptedSession);
  if (!restoreResult.ok) {
    return {
      ok: true,
      authenticated: false,
      error: restoreResult.error,
      ...(restoreResult.encryptedSession ? { encryptedSession: restoreResult.encryptedSession } : {})
    };
  }

  return {
    ok: true,
    authenticated: true,
    user: restoreResult.user,
    ...(restoreResult.encryptedSession ? { encryptedSession: restoreResult.encryptedSession } : {})
  };
}

module.exports = {
  signUp,
  signIn,
  signOut,
  signOutSession,
  getSession,
  restoreSession,
  checkAuthStatus,
  encryptData,
  decryptData,
  syncUserProfile,
  generateFriendCode
};