'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  parseEvent,
  parseSteamLogEvent,
  monitorSteamSession
} = require('../steamSessionMonitor');

function tempLog(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-steam-monitor-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'gameprocess_log.txt');
  fs.writeFileSync(file, '', 'utf8');
  return file;
}

function waitFor(promise, milliseconds = 1000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout no teste')), milliseconds))
  ]);
}

test('parser detalhado preserva parseEvent e extrai PID', () => {
  assert.equal(parseEvent('AppID 123 adding PID 44 as a tracked process', '123'), 'start');
  assert.equal(parseEvent('AppID 123 no longer tracking PID 44, exit code 0', '123'), 'process-end');
  assert.equal(parseEvent('Remove 123 from running list', '123'), 'end');
  assert.deepEqual(parseSteamLogEvent('AppID 123 adding PID 44 as a tracked process', '123'), {
    type: 'start', appId: '123', pid: '44'
  });
  assert.deepEqual(parseSteamLogEvent('AppID 123 no longer tracking PID 44, exit code 0', '123'), {
    type: 'process-end', appId: '123', pid: '44'
  });
  assert.equal(parseSteamLogEvent('AppID 999 adding PID 44', '123'), null);
});

test('process-end finaliza a sessão uma única vez', async t => {
  const file = tempLog(t);
  let startedPid = null;
  let endedPid = null;
  let starts = 0;
  let ends = 0;
  let stops = 0;
  let resolveStart;
  let resolveEnd;
  const started = new Promise(resolve => { resolveStart = resolve; });
  const ended = new Promise(resolve => { resolveEnd = resolve; });

  const stop = monitorSteamSession(file, '123', event => {
    starts++;
    startedPid = event.pid;
    resolveStart();
  }, () => {
    ends++;
    resolveEnd();
  }, () => {
    stops++;
  }, event => {
    endedPid = event.pid;
  }, { pollMs: 10, timeoutMs: 500 });

  fs.appendFileSync(file, 'AppID 123 adding PID 44 as a tracked process\n');
  await waitFor(started);
  fs.appendFileSync(file, 'AppID 123 no longer tracking PID 44, exit code 0\n');
  await waitFor(ended);
  stop();

  assert.equal(startedPid, 44);
  assert.equal(endedPid, 44);
  assert.equal(starts, 1);
  assert.equal(ends, 1);
  assert.equal(stops, 1);
});

test('timeout antes do início para o monitor sem chamar onEnd', async t => {
  const file = tempLog(t);
  let stops = 0;
  let ends = 0;
  let resolveStop;
  const stopped = new Promise(resolve => { resolveStop = resolve; });

  monitorSteamSession(file, '123', () => {}, () => { ends++; }, () => {
    stops++;
    resolveStop();
  }, () => {}, { pollMs: 10, timeoutMs: 30 });

  await waitFor(stopped);
  assert.equal(stops, 1);
  assert.equal(ends, 0);
});
