const fs = require('node:fs');

function parseSteamLogEvent(line, appId) {
  const id = String(appId);
  const text = String(line || '');
  const match = /(?:AppID|Game)\s+(\d+)\s+(adding PID|no longer tracking PID)\s+(\d+)\b/i.exec(text);
  if (match && match[1] === id) {
    return {
      type: match[2].toLowerCase().startsWith('adding') ? 'start' : 'process-end',
      appId: id,
      pid: match[3]
    };
  }

  const removed = /\bRemove\s+(\d+)\s+from running list\b/i.exec(text);
  if (removed && removed[1] === id) return { type: 'end', appId: id, pid: null };
  return null;
}

function parseEvent(line, appId) {
  return parseSteamLogEvent(line, appId)?.type || null;
}

// Acompanha somente linhas novas do log após o pedido de lançamento.
function monitorSteamSession(logPath, appId, onStart, onEnd, onStop = () => {}, onProcessEnd = () => {}, options = {}) {
  let offset = 0;
  let pending = '';
  let started = false;
  let stopped = false;
  let finished = false;
  const activePids = new Set();
  const requestedAt = Date.now();
  const pollMs = options.pollMs ?? 2000;
  const timeoutMs = options.timeoutMs ?? 120000;
  try { offset = fs.statSync(logPath).size; } catch (_) {}

  const timer = setInterval(() => {
    if (stopped) return;
    if (!started && Date.now() - requestedAt > timeoutMs) {
      stop();
      return;
    }

    try {
      const size = fs.statSync(logPath).size;
      if (size < offset) { offset = 0; pending = ''; }
      if (size === offset) return;
      const fd = fs.openSync(logPath, 'r');
      let chunk;
      try {
        chunk = Buffer.alloc(size - offset);
        const count = fs.readSync(fd, chunk, 0, chunk.length, offset);
        offset += count;
        chunk = chunk.subarray(0, count);
      } finally { fs.closeSync(fd); }
      const lines = (pending + chunk.toString('utf8')).split(/\r?\n/);
      pending = lines.pop();

      for (const line of lines) {
        const event = parseSteamLogEvent(line, appId);
        if (!event) continue;

        if (event.type === 'start') {
          const pid = Number(event.pid);
          if (pid && !activePids.has(pid)) {
            activePids.add(pid);
            started = true;
            onStart({ appId, pid });
          }
          continue;
        }

        if (event.type === 'process-end') {
          const pid = Number(event.pid);
          if (pid) {
            activePids.delete(pid);
            onProcessEnd({ appId, pid });
          }
          if (started && activePids.size === 0) {
            finish();
            return;
          }
          continue;
        }

        if (event.type === 'end') {
          finish();
          return;
        }
      }
    } catch (_) {}
  }, pollMs);

  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    onStop();
  }

  function finish() {
    if (finished) return;
    finished = true;
    stop();
    onEnd();
  }

  return stop;
}

module.exports = { parseEvent, parseSteamLogEvent, monitorSteamSession };
