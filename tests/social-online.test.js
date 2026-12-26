const test = require('node:test');
const assert = require('node:assert/strict');
const https = require('https');
const { EventEmitter } = require('events');
const { createSocialStore } = require('../socialStore');
const supabaseAuth = require('../supabaseAuth');

function mockHttps(handler) {
  const original = https.request;
  const calls = [];

  https.request = (options, callback) => {
    const req = new EventEmitter();
    let payload = '';

    req.setTimeout = () => req;
    req.destroy = error => {
      process.nextTick(() => req.emit('error', error));
    };
    req.write = chunk => {
      payload += chunk;
      return true;
    };
    req.end = () => {
      const call = {
        options,
        body: payload ? JSON.parse(payload) : null,
      };
      calls.push(call);

      let result;
      try {
        result = handler(call);
      } catch (error) {
        process.nextTick(() => req.emit('error', error));
        return;
      }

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

  return {
    calls,
    restore() {
      https.request = original;
    },
  };
}

async function withMock(handler, run) {
  const mock = mockHttps(handler);
  try {
    return await run(mock.calls);
  } finally {
    mock.restore();
  }
}

const rpcPath = '/rest/v1/rpc/get_eclipse7_social_profiles_v2';
const target = {
  id: 'target-user',
  nickname: 'Ana',
  avatar_url: null,
  friend_code: 'E7-AAAA-BBBB-CCCC',
};

function friendRequestHandler(createdBody) {
  return call => {
    const { options, body } = call;

    if (options.path === rpcPath) {
      assert.equal(body.p_code, 'E7-AAAA-BBBB-CCCC');
      assert.equal(body.p_ids, null);
      assert.equal(options.headers.Prefer, undefined);
      return { body: [target] };
    }

    if (options.method === 'GET' && options.path.startsWith('/rest/v1/friendships')) {
      return { body: [] };
    }

    if (options.method === 'GET' && options.path.startsWith('/rest/v1/friend_requests')) {
      return { body: [] };
    }

    if (options.method === 'POST' && options.path === '/rest/v1/friend_requests') {
      assert.deepEqual(body, {
        sender_id: 'sender-user',
        receiver_id: target.id,
        status: 'pending',
      });
      assert.equal(options.headers.Prefer, 'return=representation');
      return { body: createdBody };
    }

    throw new Error(`Requisição inesperada: ${options.method} ${options.path}`);
  };
}

test('envia a solicitação ao destinatário encontrado pela RPC', { concurrency: false }, async () => {
  await withMock(friendRequestHandler([{
    id: 'request-1',
    sender_id: 'sender-user',
    receiver_id: target.id,
    status: 'pending',
  }]), async calls => {
    const result = await createSocialStore().request(
      'test-token',
      'sender-user',
      '  e7-aaaa-bbbb-cccc  '
    );

    assert.deepEqual(result, { sent: true, requestId: 'request-1' });
    assert.equal(calls.filter(call => call.options.path === '/rest/v1/friend_requests' && call.options.method === 'POST').length, 1);
  });
});

test('não apresenta sucesso quando o Supabase não confirma a solicitação', { concurrency: false }, async () => {
  await withMock(friendRequestHandler([]), async () => {
    await assert.rejects(
      createSocialStore().request('test-token', 'sender-user', target.friend_code),
      /confirmar o envio da solicitação/
    );
  });
});

test('exibe a solicitação recebida com o perfil do remetente obtido pela RPC', { concurrency: false }, async () => {
  const self = {
    id: 'receiver-user',
    nickname: 'Bia',
    friend_code: 'E7-DDDD-EEEE-FFFF',
  };
  const incoming = {
    id: 'request-incoming',
    sender_id: 'sender-user',
    receiver_id: 'receiver-user',
    status: 'pending',
  };

  await withMock(call => {
    const { options, body } = call;

    if (options.path === rpcPath) {
      assert.equal(body.p_code, null);
      assert.deepEqual(body.p_ids, ['sender-user']);
      return { body: [{ ...target, id: 'sender-user' }] };
    }
    if (options.method === 'GET' && options.path.startsWith('/rest/v1/profiles')) {
      return { body: [self] };
    }
    if (options.method === 'GET' && options.path.startsWith('/rest/v1/friendships')) {
      return { body: [] };
    }
    if (options.method === 'GET' && options.path.startsWith('/rest/v1/friend_requests')) {
      return { body: options.path.includes('receiver_id=eq.receiver-user') ? [incoming] : [] };
    }

    throw new Error(`Requisição inesperada: ${options.method} ${options.path}`);
  }, async () => {
    const state = await createSocialStore().state('test-token', 'receiver-user');

    assert.equal(state.self.code, self.friend_code);
    assert.equal(state.requests.length, 1);
    assert.equal(state.requests[0].outgoing, false);
    assert.equal(state.requests[0].person.name, 'Ana');
    assert.equal(state.requests[0].person.code, target.friend_code);
  });
});

test('mantém o código de amigo existente durante a sincronização', { concurrency: false }, async () => {
  const existingCode = 'E7-AAAA-BBBB-CCCC';

  await withMock(call => {
    const { options, body } = call;

    if (options.method === 'GET' && options.path.startsWith('/rest/v1/profiles')) {
      return { body: [{ id: 'user-1', friend_code: existingCode }] };
    }
    if (options.method === 'PATCH' && options.path.startsWith('/rest/v1/profiles')) {
      assert.equal(Object.prototype.hasOwnProperty.call(body, 'friend_code'), false);
      assert.equal(options.headers.Prefer, 'return=representation');
      return { body: [{ id: 'user-1', friend_code: existingCode }] };
    }

    throw new Error(`Requisição inesperada: ${options.method} ${options.path}`);
  }, async () => {
    const result = await supabaseAuth.syncUserProfile('test-token', {
      id: 'user-1',
      user_metadata: { nickname: 'RODRIGO' },
    });

    assert.equal(result.ok, true);
    assert.equal(result.id, 'user-1');
    assert.equal(result.friendCode, existingCode);
  });
});

test('cria o perfil com o ID do usuário autenticado', { concurrency: false }, async () => {
  await withMock(call => {
    const { options, body } = call;

    if (options.method === 'GET' && options.path.startsWith('/rest/v1/profiles')) {
      return { body: [] };
    }
    if (options.method === 'POST' && options.path === '/rest/v1/profiles?select=id,friend_code') {
      assert.equal(body.id, 'user-2');
      assert.equal(options.headers.Prefer, 'return=representation');
      return { body: [body] };
    }

    throw new Error(`Requisição inesperada: ${options.method} ${options.path}`);
  }, async () => {
    const result = await supabaseAuth.syncUserProfile('test-token', {
      id: 'user-2',
      user_metadata: { nickname: 'NOVO' },
    });

    assert.equal(result.ok, true);
    assert.equal(result.id, 'user-2');
    assert.match(result.friendCode, /^E7-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
  });
});

test('falha a sincronização se a atualização não for confirmada', { concurrency: false }, async () => {
  await withMock(call => {
    const { options } = call;

    if (options.method === 'GET' && options.path.startsWith('/rest/v1/profiles')) {
      return { body: [{ id: 'user-1', friend_code: 'E7-AAAA-BBBB-CCCC' }] };
    }
    if (options.method === 'PATCH' && options.path.startsWith('/rest/v1/profiles')) {
      return { body: [] };
    }

    throw new Error(`Requisição inesperada: ${options.method} ${options.path}`);
  }, async () => {
    await assert.rejects(
      supabaseAuth.syncUserProfile('test-token', { id: 'user-1' }),
      /confirmar a sincronização do perfil/
    );
  });
});
