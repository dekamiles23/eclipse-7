(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LibraryView = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  function pathKey(path) {
    return String(path || '').replace(/\\/g, '/').toLowerCase().replace(/^steam:\/+/, 'steam://');
  }

  function isMultiplayer(...sources) {
    const words = sources.flatMap(source => {
      if (!source) return [];
      return [source.multiplayer === true ? 'multiplayer' : '',
        source.coop === true ? 'coop' : '', source.category, source.categoria,
        source.genre, source.genero, ...(Array.isArray(source.tags) ? source.tags : []),
        ...(Array.isArray(source.categories) ? source.categories : [])];
    });
    return words.some(word => typeof word === 'string' &&
      /multi[ -]?player|multijogador|co[ -]?op(?:erativ[oa]|erative)?|cooperativ[oa]|jogadores locais|\bpvp\b|\bpve\b/i.test(word));
  }

  function buildRows(items, gameData, metadata, getGameId, stats = {}) {
    const byPath = new Map(Object.values(metadata || {}).filter(Boolean)
      .map(entry => [pathKey(entry.gamePath), entry]));
    const statsByPath = new Map(Object.values(stats || {}).filter(Boolean)
      .map(entry => [pathKey(entry.caminhoExe), entry]));
    return (items || []).map(item => {
      const entry = gameData?.[getGameId(item)] || {};
      const meta = byPath.get(pathKey(item.path)) || {};
      const stat = statsByPath.get(pathKey(item.path)) || {};
      return { ...item,
        localCoverPath: item.localCoverPath || meta.capa || undefined,
        addedAt: Number(item.addedAt) || Number(meta.dataAdicionado) || Number(stat.dataAdicionado) || 0,
        playtime: Math.max(Number(entry.playtime) || 0, (Number(stat.tempoJogado) || 0) * 60),
        multiplayer: isMultiplayer(item, entry, meta, stat)
      };
    });
  }

  function filterRows(rows, mode) {
    const result = [...rows];
    if (mode === 'recentes') return result.sort((a, b) => b.addedAt - a.addedAt);
    if (mode === 'maisjogados') return result.filter(x => x.playtime > 0).sort((a, b) => b.playtime - a.playtime);
    if (mode === 'multiplayer') return result.filter(x => x.multiplayer);
    return result;
  }
  return { buildRows, filterRows, isMultiplayer };
});
