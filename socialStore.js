
const crypto = require('crypto');
const https = require('https');
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = require('./supabaseConnection');

function friendCode(id) {
  const hex = crypto
    .createHash('sha256')
    .update(id)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();

  return `E7-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8)}`;
}

function createSocialStore() {
  const baseUrl = SUPABASE_URL.replace(/\/$/, '');

  // Requisição autenticada ao Supabase
  function request(method, table, accessToken, query = '', body = null, prefer = 'return=representation') {
    return new Promise((resolve, reject) => {
      const url = new URL(`${baseUrl}/rest/v1/${table}${query}`);

      const headers = {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      };

      if (body !== null && prefer) {
        headers.Prefer = prefer;
      }

      const payload = body === null ? null : JSON.stringify(body);

      if (payload) {
        headers['Content-Length'] = Buffer.byteLength(payload);
      }

      const options = {
        hostname: url.hostname,
        port: 443,
        path: url.pathname + url.search,
        method,
        headers,
      };

      const req = https.request(options, res => {
        let data = '';

        res.on('data', chunk => {
          data += chunk;
        });

        res.on('end', () => {
          let parsed = null;

          try {
            parsed = data ? JSON.parse(data) : null;
          } catch (_) {
            parsed = data;
          }

          if (res.statusCode < 200 || res.statusCode >= 300) {
            const message =
              parsed?.message ||
              parsed?.error_description ||
              parsed?.hint ||
              `Erro HTTP ${res.statusCode}`;

            return reject(new Error(message));
          }

          resolve(parsed);
        });
      });

      req.on('error', reject);

      req.setTimeout(15000, () => {
        req.destroy(new Error('Tempo limite de conexão com o Supabase.'));
      });

      if (payload) req.write(payload);
      req.end();
    });
  }

  function asRows(result) {
    if (Array.isArray(result)) return result;
    return result ? [result] : [];
  }

  const presenceLabels = {
    online: 'Online',
    away: 'Ausente',
    dnd: 'Não perturbar',
    invisible: 'Invisível',
    offline: 'Offline',
  };
  const presenceAliases = {
    online: 'online',
    active: 'online',
    disponivel: 'online',
    disponível: 'online',
    away: 'away',
    ausente: 'away',
    idle: 'away',
    dnd: 'dnd',
    do_not_disturb: 'dnd',
    nao_perturbar: 'dnd',
    não_perturbar: 'dnd',
    invisible: 'invisible',
    invisivel: 'invisible',
    offline: 'offline',
  };
  const presenceTimeoutMs = 2 * 60 * 1000;

  function normalizePresence(value) {
    const key = String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    return presenceAliases[key] || null;
  }

  function isMissingRpc(error) {
    return /could not find the function|pgrst202|schema cache/i.test(String(error?.message || ''));
  }

  async function socialProfiles(accessToken, params) {
    const call = rpc => request('POST', rpc, accessToken, '', params, null);

    try {
      return asRows(await call('rpc/get_eclipse7_social_profiles_v2'));
    } catch (err) {
      if (!isMissingRpc(err)) throw err;

      try {
        // Mantém a busca de amigos funcionando antes da migration de presença.
        return asRows(await call('rpc/get_eclipse7_social_profiles'));
      } catch (fallbackError) {
        if (isMissingRpc(fallbackError)) {
          throw new Error('A busca online de amigos ainda não foi configurada no Supabase. Aplique os scripts supabase-friend-requests.sql e supabase-presence.sql.');
        }
        throw fallbackError;
      }
    }
  }

function auth(accessToken, userId) {
  if (!accessToken || !userId) {
    throw new Error('Entre na sua conta online para usar os amigos.');
  }
}

async function heartbeat(accessToken, userId) {
  auth(accessToken, userId);

  // Só atualiza a atividade; a presença escolhida manualmente é preservada.
  await request(
    'PATCH',
    'profiles',
    accessToken,
    `?id=eq.${encodeURIComponent(userId)}`,
    { last_seen: new Date().toISOString() }
  );

  return { success: true };
}

async function setPresence(accessToken, userId, presence) {
  auth(accessToken, userId);
  const normalized = normalizePresence(presence);
  if (!normalized) throw new Error('Escolha uma presença válida.');

  const lastSeen = new Date().toISOString();
  const updated = await request(
    'PATCH',
    'profiles',
    accessToken,
    `?id=eq.${encodeURIComponent(userId)}&select=id,presence_status,last_seen`,
    { presence_status: normalized, last_seen: lastSeen }
  );
  const row = Array.isArray(updated) ? updated[0] : updated;

  if (row?.id !== userId || normalizePresence(row.presence_status) !== normalized) {
    throw new Error('Não foi possível salvar a presença online.');
  }

  return { presence: normalized, lastSeen: row.last_seen || lastSeen };
}

function presenceTimestamp(value) {
  if (!value) return NaN;
  if (value instanceof Date) return value.getTime();

  let text = String(value).trim().replace(' ', 'T');
  text = text.replace(/([+-]\d{2})$/, '$1:00');
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) text += 'Z';
  const parsed = new Date(text).getTime();
  return Number.isFinite(parsed) ? parsed : NaN;
}

function presenceFromProfile(profile) {
  const explicit = normalizePresence(profile.presence_status);
  const seen = presenceTimestamp(profile.last_seen);
  const hasSeen = Number.isFinite(seen);
  const stale = hasSeen && Date.now() - seen > presenceTimeoutMs;

  if (explicit === 'invisible') return 'invisible';
  if (explicit === 'offline' || stale || !hasSeen) return 'offline';
  if (explicit) return explicit;
  return 'online';
}

  function profilePerson(profile) {
    const presence = presenceFromProfile(profile);
    return {
      id: profile.id,
      name: profile.nickname || 'Jogador',
      avatar: profile.avatar_url || null,
      code: profile.friend_code || null,
      presence,
      online: ['online', 'away', 'dnd'].includes(presence),
      status: presenceLabels[presence] || presenceLabels.offline,
    };
  }

  async function getProfiles(accessToken, ids) {
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    if (!uniqueIds.length) return [];

    return socialProfiles(accessToken, { p_code: null, p_ids: uniqueIds });
  }

  async function state(accessToken, userId) {
    auth(accessToken, userId);

    const [selfProfiles, friendships, incoming, outgoing] = await Promise.all([
      request(
        'GET',
        'profiles',
        accessToken,
        `?select=id,nickname,avatar_url,friend_code,presence_status,last_seen&id=eq.${userId}`
      ),

      request(
        'GET',
        'friendships',
        accessToken,
        `?select=id,user_a,user_b&or=(user_a.eq.${userId},user_b.eq.${userId})`
      ),

      request(
        'GET',
        'friend_requests',
        accessToken,
        `?select=id,sender_id,receiver_id,status,created_at&receiver_id=eq.${userId}&status=eq.pending&order=created_at.desc`
      ),

      request(
        'GET',
        'friend_requests',
        accessToken,
        `?select=id,sender_id,receiver_id,status,created_at&sender_id=eq.${userId}&status=eq.pending&order=created_at.desc`
      ),
    ]);

    if (!selfProfiles.length) {
      throw new Error('Seu perfil online não foi encontrado. Entre novamente na sua conta.');
    }

    const friendIds = friendships.map(f =>
      f.user_a === userId ? f.user_b : f.user_a
    );

    const otherIds = [
      ...friendIds,
      ...incoming.map(r => r.sender_id),
      ...outgoing.map(r => r.receiver_id),
    ];

    const otherProfiles = await getProfiles(accessToken, otherIds);
    const profileMap = new Map(
      otherProfiles.map(p => [p.id, profilePerson(p)])
    );
    const requestPerson = id => profileMap.get(id) || {
      id,
      name: 'Jogador',
      avatar: null,
      code: null,
      online: false,
      status: 'Offline',
    };

    const friends = friendIds
      .map(id => profileMap.get(id))
      .filter(Boolean);

    const requests = [
      ...incoming.map(r => ({
        id: r.id,
        outgoing: false,
        person: requestPerson(r.sender_id),
      })),

      ...outgoing.map(r => ({
        id: r.id,
        outgoing: true,
        person: requestPerson(r.receiver_id),
      })),
    ].filter(r => r.person);

    return {
      self: profilePerson(selfProfiles[0]),
      friends,
      requests,
    };
  }

  async function findOnlineProfileByCode(accessToken, code) {
    const normalized = String(code || '').trim().toUpperCase();

    if (!/^E7-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/.test(normalized)) {
      throw new Error('Digite um código de amigo válido.');
    }

    const profiles = await socialProfiles(accessToken, {
      p_code: normalized,
      p_ids: null,
    });

    return profiles[0] || null;
  }

  async function requestFriend(accessToken, userId, identifier) {
    auth(accessToken, userId);

    const target = await findOnlineProfileByCode(accessToken, identifier);

    if (!target) {
      throw new Error('Perfil não encontrado. Verifique o código de amigo.');
    }

    if (target.id === userId) {
      throw new Error('Você não pode adicionar seu próprio perfil.');
    }

    const [existingFriendship, sent, received] = await Promise.all([
      request(
        'GET',
        'friendships',
        accessToken,
        `?select=id&or=(and(user_a.eq.${userId},user_b.eq.${target.id}),and(user_a.eq.${target.id},user_b.eq.${userId}))`
      ),

      request(
        'GET',
        'friend_requests',
        accessToken,
        `?select=id,status&sender_id=eq.${userId}&receiver_id=eq.${target.id}&status=eq.pending`
      ),

      request(
        'GET',
        'friend_requests',
        accessToken,
        `?select=id,status&sender_id=eq.${target.id}&receiver_id=eq.${userId}&status=eq.pending`
      ),
    ]);

    if (existingFriendship.length) {
      throw new Error('Vocês já são amigos.');
    }

    if (sent.length || received.length) {
      throw new Error('Já existe uma solicitação pendente entre vocês.');
    }

    const created = await request(
      'POST',
      'friend_requests',
      accessToken,
      '',
      {
        sender_id: userId,
        receiver_id: target.id,
        status: 'pending',
      }
    );
    const requestRow = asRows(created)[0];

    if (
      !requestRow?.id ||
      requestRow.sender_id !== userId ||
      requestRow.receiver_id !== target.id ||
      requestRow.status !== 'pending'
    ) {
      throw new Error('Não foi possível confirmar o envio da solicitação de amizade.');
    }

    return { sent: true, requestId: requestRow.id };
  }

  async function respond(accessToken, userId, requestId, accept) {
    auth(accessToken, userId);

    const result = await request(
      'PATCH',
      'friend_requests',
      accessToken,
      `?id=eq.${encodeURIComponent(requestId)}&receiver_id=eq.${userId}&status=eq.pending`,
      {
        status: accept === true ? 'accepted' : 'rejected',
      }
    );

    if (!result?.length) {
      throw new Error('Solicitação não encontrada ou já respondida.');
    }

    return { accepted: accept === true };
  }

  async function messages(accessToken, userId, otherId) {
    auth(accessToken, userId);

    if (!otherId || otherId === userId) {
      throw new Error('Destinatário inválido.');
    }

    const friendships = await request(
      'GET',
      'friendships',
      accessToken,
      `?select=id&or=(and(user_a.eq.${userId},user_b.eq.${otherId}),and(user_a.eq.${otherId},user_b.eq.${userId}))`
    );

    if (!friendships.length) {
      throw new Error('Conversa indisponível. Vocês precisam ser amigos.');
    }

    const query =
      `?select=id,sender_id,receiver_id,body,created_at` +
      `&or=(and(sender_id.eq.${userId},receiver_id.eq.${otherId}),and(sender_id.eq.${otherId},receiver_id.eq.${userId}))` +
      `&order=created_at.asc`;

    const rows = await request(
      'GET',
      'messages',
      accessToken,
      query
    );

    return rows.map(m => ({
      id: m.id,
      from: m.sender_id,
      to: m.receiver_id,
      body: m.body,
      time: new Date(m.created_at).getTime(),
    }));
  }

  async function send(accessToken, userId, otherId, value) {
    auth(accessToken, userId);

    const body = String(value || '').trim();

    if (!body || body.length > 2000) {
      throw new Error('A mensagem deve ter de 1 a 2000 caracteres.');
    }

    if (!otherId || otherId === userId) {
      throw new Error('Destinatário inválido.');
    }

    const result = await request(
      'POST',
      'messages',
      accessToken,
      '',
      {
        sender_id: userId,
        receiver_id: otherId,
        body,
      }
    );

    const message = result?.[0];

    if (!message) {
      throw new Error('Não foi possível enviar a mensagem.');
    }

    return {
      id: message.id,
      from: message.sender_id,
      to: message.receiver_id,
      body: message.body,
      time: new Date(message.created_at).getTime(),
    };
  }

return {
  state,
  request: requestFriend,
  respond,
  messages,
  send,
  heartbeat,
  setPresence,
};
}

module.exports = {
  createSocialStore,
  friendCode,
};
