const fs = require('node:fs');

function parseEvent(line, appId) {
  const id = String(appId);
  const match = /(?:AppID|Game)\s+(\d+)\s+(adding PID|no longer tracking PID)\b/i.exec(line);
  if (match && match[1] === id) return match[2].toLowerCase().startsWith('adding') ? 'start' : 'process-end';
  const removed = /\bRemove\s+(\d+)\s+from running list\b/i.exec(line);
  return removed && removed[1] === id ? 'end' : null;
}

// Acompanha somente linhas novas do log após o pedido de lançamento.
function monitorSteamSession(logPath, appId, onStart, onEnd, onStop = () => {}) {
  let offset = 0;
  let pending = '';
  let started = false;
  const requestedAt = Date.now();
  try { offset = fs.statSync(logPath).size; } catch (_) {}
  const timer = setInterval(() => {
    if (!started && Date.now() - requestedAt > 120000) return stop();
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
        const event = parseEvent(line, appId);
        if (event === 'start' && !started) { started = true; onStart(); }
        if (event === 'end' && started) { stop(); onEnd(); return; }
      }
    } catch (_) {}
  }, 2000);
  function stop() { clearInterval(timer); onStop(); }
  return stop;
}

module.exports = { parseEvent, monitorSteamSession };
