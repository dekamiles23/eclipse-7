const test = require('node:test');
const assert = require('node:assert/strict');
const https = require('https');
const { EventEmitter } = require('events');
const supabaseAuth = require('../supabaseAuth');

const user = {
  id: 'user-1',
  email: 'test@example.com',
  user_metadata: { nickname: 'Teste' }
};
const friendCode = 'E7-0000-0000-0001';

function encryptedSession(overrides = {}) {
  return Buffer.from(JSON.stringify({
    access_token: 'old-access-token',
    refresh_token: 'old-refresh-token',
    expires_at: 1,
    user,
    ...overrides
  })).toString('base64');
}

function mockHttp(handler) {
  const original = https.request;
  const calls = [];

  https.request = (options, callback) => {
    const req = new EventEmitter();
    let payload = '';
    req.write = chunk => { payload += chunk; return true; };
    req.end = () => {
      const call = {
        method: options.method,
        path: options.path,
        body: payload ? JSON.parse(payload) : null,
        authorization: options.headers.Authorization
      };
      calls.push(call);

      let result;
      try {
        result = handler(call);
      } catch (error) {
        process.nextTick(() => req.emit('error', error));
        return;
      }

      if (result?.networkError) {
        process.nextTick(() => req.emit('error', new Error(result.networkError)));
        return;
      }

      const res = new EventEmitter();
      res.statusCode = result?.status ?? 200;
      callback(res);
      process.nextTick(() => {
        if (result?.body !== undefined) res.emit('data', JSON.stringify(result.body));
        res.emit('end');
      });
    };
    return req;
  };

  return {
    calls,
    restore() { https.request = original; }
  };
}

async function withMock(handler, run) {
  const mock = mockHttp(handler);
  try {
    return await run(mock.calls);
  } finally {
    mock.restore();
  }
}

function profileHandler(call) {
  if (call.path.startsWith('/rest/v1/profiles')) {
    return { body: [{ id: user.id, friend_code: friendCode }] };
  }
  throw new Error(`Requisição inesperada: ${call.method} ${call.path}`);
}

test('renova access token expirado e devolve a nova sessão persistida', { concurrency: false }, async () => {
  await withMock(call => {
    if (call.path === '/auth/v1/user' && call.authorization === 'Bearer old-access-token') {
      return { status: 401, body: { message: 'Invalid JWT' } };
    }
    if (call.path === '/auth/v1/token?grant_type=refresh_token') {
      assert.deepEqual(call.body, { refresh_token: 'old-refresh-token' });
      return {
        body: {
          access_token: 'new-access-token',
          refresh_token: 'new-refresh-token',
          expires_in: 3600,
          user
        }
      };
    }
    if (call.path === '/auth/v1/user' && call.authorization === 'Bearer new-access-token') {
      return { body: user };
    }
    return profileHandler(call);
  }, async calls => {
    const result = await supabaseAuth.restoreSession(encryptedSession());

    assert.equal(result.ok, true);
    assert.equal(result.session.access_token, 'new-access-token');
    assert.equal(result.session.refresh_token, 'new-refresh-token');
    assert.ok(result.encryptedSession);
    const saved = JSON.parse(Buffer.from(result.encryptedSession, 'base64').toString('utf8'));
    assert.equal(saved.access_token, 'new-access-token');
    assert.equal(saved.refresh_token, 'new-refresh-token');
    assert.ok(calls.some(call => call.path === '/auth/v1/token?grant_type=refresh_token'));
    assert.equal(calls.filter(call => call.path === '/auth/v1/user').length, 2);
  });
});

test('informa sessão inválida quando o refresh token também é recusado', { concurrency: false }, async () => {
  await withMock(call => {
    if (call.path === '/auth/v1/user') return { status: 401, body: { message: 'Invalid JWT' } };
    if (call.path === '/auth/v1/token?grant_type=refresh_token') {
      return { status: 400, body: { message: 'Invalid refresh token' } };
    }
    throw new Error(`Requisição inesperada: ${call.method} ${call.path}`);
  }, async calls => {
    const result = await supabaseAuth.restoreSession(encryptedSession());
    assert.equal(result.ok, false);
    assert.equal(result.error, 'Sessão expirada ou inválida');
    assert.equal(calls.some(call => call.path.startsWith('/rest/v1/profiles')), false);
  });
});

test('não renova nem descarta a sessão quando o access token ainda é válido', { concurrency: false }, async () => {
  await withMock(call => {
    if (call.path === '/auth/v1/user') return { body: user };
    return profileHandler(call);
  }, async calls => {
    const result = await supabaseAuth.restoreSession(encryptedSession({ expires_at: 9999999999 }));
    assert.equal(result.ok, true);
    assert.equal(result.encryptedSession, undefined);
    assert.equal(calls.some(call => call.path.includes('grant_type=refresh_token')), false);
  });
});

test('preserva erro de rede em vez de chamar a sessão de expirada', { concurrency: false }, async () => {
  await withMock(() => ({ networkError: 'network offline' }), async calls => {
    const result = await supabaseAuth.restoreSession(encryptedSession());
    assert.equal(result.ok, false);
    assert.equal(result.error, 'network offline');
    assert.equal(calls.length, 1);
  });
});
