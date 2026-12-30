const test = require('node:test');
const assert = require('node:assert/strict');
const https = require('https');
const { EventEmitter } = require('events');
const { createSocialStore } = require('../socialStore');

const rpcV2 = '/rest/v1/rpc/get_eclipse7_social_profiles_v2';
const rpcLegacy = '/rest/v1/rpc/get_eclipse7_social_profiles';

function mockHttps(handler) {
  const original = https.request;
  https.request = (options, callback) => {
    const req = new EventEmitter();
    let payload = '';
    req.setTimeout = () => req;
    req.destroy = error => process.nextTick(() => req.emit('error', error));
    req.write = chunk => { payload += chunk; return true; };
    req.end = () => {
      const call = { options, body: payload ? JSON.parse(payload) : null };
      let result;
      try { result = handler(call); }
      catch (error) { process.nextTick(() => req.emit('error', error)); return; }
      const res = new EventEmitter();
      res.statusCode = result.status ?? 200;
      callback(res);
      process.nextTick(() => {
        if (result.body !== undefined) res.emit('data', JSON.stringify(result.body));
        res.emit('end');
      });
    };
    return req;
  };
  return () => { https.request = original; };
}

async function withMock(handler, run) {
  const restore = mockHttps(handler);
  try { return await run(); }
  finally { restore(); }
}

test('salva a presença manual e confirma a atualização', { concurrency: false }, async () => {
  await withMock(call => {
    if (call.options.method === 'PATCH' && call.options.path.startsWith('/rest/v1/profiles')) {
      assert.equal(call.body.presence_status, 'dnd');
      assert.ok(call.body.last_seen);
      return { body: [{ id: 'user-1', presence_status: call.body.presence_status, last_seen: call.body.last_seen }] };
    }
    throw new Error(`Requisição inesperada: ${call.options.method} ${call.options.path}`);
  }, async () => {
    const result = await createSocialStore().setPresence('token', 'user-1', 'Não perturbar');
    assert.equal(result.presence, 'dnd');
    assert.ok(result.lastSeen);
  });
});

test('heartbeat atualiza atividade sem sobrescrever a presença manual', { concurrency: false }, async () => {
  await withMock(call => {
    if (call.options.method === 'PATCH' && call.options.path.startsWith('/rest/v1/profiles')) {
      assert.equal(Object.prototype.hasOwnProperty.call(call.body, 'presence_status'), false);
      assert.ok(call.body.last_seen);
      return { body: [] };
    }
    throw new Error(`Requisição inesperada: ${call.options.method} ${call.options.path}`);
  }, async () => {
    assert.deepEqual(await createSocialStore().heartbeat('token', 'user-1'), { success: true });
  });
});

test('lista amigos com online, ausente, não perturbar, invisível e offline por inatividade', { concurrency: false }, async () => {
  const now = Date.now();
  const self = { id: 'self', nickname: 'Eu', friend_code: 'E7-0000-0000-0001', presence_status: 'online', last_seen: new Date(now).toISOString() };
  const profiles = [
    { id: 'online-user', nickname: 'Online', presence_status: 'online', last_seen: new Date(now).toISOString() },
    { id: 'away-user', nickname: 'Away', presence_status: 'away', last_seen: new Date(now).toISOString() },
    { id: 'dnd-user', nickname: 'DND', presence_status: 'dnd', last_seen: new Date(now).toISOString() },
    { id: 'invisible-user', nickname: 'Invisible', presence_status: 'invisible', last_seen: new Date(now).toISOString() },
    { id: 'stale-user', nickname: 'Stale', presence_status: 'online', last_seen: new Date(now - 3 * 60 * 1000).toISOString().replace('T', ' ').replace('Z', '+00') },
    { id: 'missing-seen-user', nickname: 'Missing seen', presence_status: 'online' },
  ];
  const friendships = profiles.map((profile, index) => ({ id: `friend-${index}`, user_a: 'self', user_b: profile.id }));

  await withMock(call => {
    const { options } = call;
    if (options.path === rpcV2) return { body: profiles };
    if (options.method === 'GET' && options.path.startsWith('/rest/v1/profiles')) return { body: [self] };
    if (options.method === 'GET' && options.path.startsWith('/rest/v1/friendships')) return { body: friendships };
    if (options.method === 'GET' && options.path.startsWith('/rest/v1/friend_requests')) return { body: [] };
    throw new Error(`Requisição inesperada: ${options.method} ${options.path}`);
  }, async () => {
    const state = await createSocialStore().state('token', 'self');
    const byId = Object.fromEntries(state.friends.map(person => [person.id, person]));
    assert.equal(state.self.presence, 'online');
    assert.equal(byId['online-user'].online, true);
    assert.equal(byId['online-user'].status, 'Online');
    assert.equal(byId['away-user'].online, true);
    assert.equal(byId['away-user'].status, 'Ausente');
    assert.equal(byId['dnd-user'].online, true);
    assert.equal(byId['dnd-user'].status, 'Não perturbar');
    assert.equal(byId['invisible-user'].online, false);
    assert.equal(byId['invisible-user'].status, 'Invisível');
    assert.equal(byId['stale-user'].online, false);
    assert.equal(byId['stale-user'].status, 'Offline');
    assert.equal(byId['missing-seen-user'].online, false);
    assert.equal(byId['missing-seen-user'].status, 'Offline');
  });
});

test('mantém a busca de amigos quando a RPC de presença ainda não existe', { concurrency: false }, async () => {
  const target = { id: 'target-user', nickname: 'Ana', friend_code: 'E7-AAAA-BBBB-CCCC' };
  await withMock(call => {
    const { options } = call;
    if (options.path === rpcV2) {
      return { status: 404, body: { message: 'Could not find the function public.get_eclipse7_social_profiles_v2 in the schema cache' } };
    }
    if (options.path === rpcLegacy) return { body: [target] };
    if (options.method === 'GET' && (options.path.startsWith('/rest/v1/friendships') || options.path.startsWith('/rest/v1/friend_requests'))) return { body: [] };
    if (options.method === 'POST' && options.path === '/rest/v1/friend_requests') {
      return { body: [{ id: 'request-1', sender_id: 'sender-user', receiver_id: target.id, status: 'pending' }] };
    }
    throw new Error(`Requisição inesperada: ${options.method} ${options.path}`);
  }, async () => {
    const result = await createSocialStore().request('token', 'sender-user', target.friend_code);
    assert.deepEqual(result, { sent: true, requestId: 'request-1' });
  });
});
