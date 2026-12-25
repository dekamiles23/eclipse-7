const test = require('node:test');
const assert = require('node:assert/strict');
const view = require('../libraryView');
const { parseEvent } = require('../steamSessionMonitor');

test('recentes, mais jogados e coop usam dados da biblioteca e das sessões', () => {
  const items = [
    { path: 'a.iso', addedAt: 10 },
    { path: 'b.exe', addedAt: 30 },
    { path: 'steam://run/123', addedAt: 20, type: 'steam' }
  ];
  const rows = view.buildRows(items, { 'a.iso': { playtime: 300 }, 'b.exe': { playtime: 60 } },
    { x: { gamePath: 'steam://run/123', tags: ['Steam', 'Online Co-op'] } }, item => item.path);
  assert.equal(view.filterRows(rows, 'recentes')[0].path, 'b.exe');
  assert.equal(view.filterRows(rows, 'maisjogados')[0].path, 'a.iso');
  assert.deepEqual(view.filterRows(rows, 'multiplayer').map(x => x.path), ['steam://run/123']);
  assert.equal(view.isMultiplayer({ tags: ['Steam'] }), false);
  assert.equal(view.isMultiplayer({ categoria: 'Multi-player' }), true);
});

test('eventos Steam correspondem somente ao jogo lançado', () => {
  assert.equal(parseEvent('AppID 123 adding PID 44 as a tracked process', '123'), 'start');
  assert.equal(parseEvent('AppID 123 no longer tracking PID 44, exit code 0', '123'), 'process-end');
  assert.equal(parseEvent('Remove 123 from running list', '123'), 'end');
  assert.equal(parseEvent('Remove 999 from running list', '123'), null);
});
