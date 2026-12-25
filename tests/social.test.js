const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const profiles = require('../profileManager');
const { createSocialStore, friendCode } = require('../socialStore');

test('solicitações, presença e mensagens persistem entre perfis locais', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-social-'));
  const first = createSocialStore(root), second = createSocialStore(root);
  try {
    const a = profiles.createProfile(root, { name: 'Ana' });
    const b = profiles.createProfile(root, { name: 'Bruno' });
    const c = profiles.createProfile(root, { name: 'Clara' });
    first.heartbeat(a.id);
    second.heartbeat(b.id, 'Jogando Teste');
    assert.equal(first.state(a.id).self.code, friendCode(a.id));
    first.request(a.id, '  cLaRa  ');
    assert.equal(first.state(c.id).requests[0].person.name, 'Ana');
    assert.throws(() => first.request(a.id, 'ANA'));
    assert.throws(() => first.request(a.id, 'inexistente'));
    first.request(a.id, friendCode(b.id));
    const request = second.state(b.id).requests[0];
    assert.equal(request.person.name, 'Ana');
    assert.equal(request.outgoing, false);
    assert.throws(() => first.request(a.id, friendCode(b.id)));
    second.respond(b.id, request.id, true);
    assert.equal(first.state(a.id).friends[0].status, 'Jogando Teste');
    first.send(a.id, b.id, 'Olá');
    assert.equal(second.messages(b.id, a.id)[0].body, 'Olá');
    assert.throws(() => first.messages(c.id, a.id));
    second.close();
    assert.equal(first.state(a.id).friends[0].online, false);
    const reopened = createSocialStore(root);
    assert.equal(reopened.messages(b.id, a.id)[0].body, 'Olá');
    reopened.close();
  } finally {
    first.close(); second.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
