const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const scanner = require('../scanner');
const appState = require('../appState');

class Element {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.classList = { toggle() {}, add() {}, remove() {} };
  }
  set innerHTML(value) { this.children = []; }
  appendChild(child) { this.children.push(child); }
  append(...children) { this.children.push(...children); }
  replaceChildren(fragment) { this.children = [...fragment.children]; }
  querySelector() { return new Element(); }
  querySelectorAll() { return []; }
  addEventListener() {}
  setAttribute() {}
}

test('o botão de escanear atualiza a grade mesmo sem metadados', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-render-'));
  const games = path.join(dir, 'games');
  const data = path.join(dir, 'data');
  try {
    fs.mkdirSync(games);
    fs.writeFileSync(path.join(games, 'Jogo.iso'), '');
    const grid = new Element();
    const folder = { value: games };
    const elements = { homeAppLibraryGrid: grid, extScanFolder: folder, extScanStatus: new Element(), extLibraryList: new Element() };
    const document = {
      getElementById: id => elements[id] || null,
      querySelectorAll: () => [],
      createElement: () => new Element(),
      createDocumentFragment: () => new Element(),
      addEventListener() {}
    };
    const context = {
      document, console, TextEncoder, btoa, setTimeout, clearTimeout, addEventListener() {},
      sagileExtensions: {
        getLibrary: async () => ({ ok: true, data: scanner.loadLibrary(data) }),
        getGameData: async () => ({ ok: true, data: {} }),
        getAllMetadata: async () => { throw Error('indisponível'); },
        getAllGameStats: async () => ({ ok: true, data: {} }),
        getEmulators: async () => ({ ok: true, data: { emulators: [] } }),
        scanFolder: async folder => ({ ok: true, ...scanner.scanAndMergeLibrary(data, folder) })
      }
    };
    context.window = context;
    vm.createContext(context);
    for (const file of ['libraryView.js', 'gameData.js', 'script.js']) {
      vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
    }
    context.fetchGameCover = async () => null;
    context.extRunScan();
    for (let i = 0; i < 20 && !grid.children.length; i++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(grid.children.length, 1, elements.extScanStatus.textContent);
    assert.equal(grid.children[0].title, 'Jogo.iso');
  } finally {
    appState.saveNow(data);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
