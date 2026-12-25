# Sistema de Categorização e Estatísticas de Jogos - Eclipse-7

## Visão Geral

Sistema completo de gerenciamento de estatísticas de jogos com rastreamento automático de tempo, tags personalizadas e filtros inteligentes.

## Estrutura de Dados

Cada jogo possui os seguintes dados:

```javascript
{
  gameId: string,           // ID único gerado a partir do caminho
  nome: string,             // Nome do jogo
  caminhoExe: string,       // Caminho do executável/ROM
  tags: string[],           // Tags personalizadas (ex: ["multiplayer", "rpg"])
  dataAdicionado: number,   // Timestamp de quando foi adicionado
  tempoJogado: number,      // Tempo total em minutos
  pid: number | null        // PID do processo ativo (null se não estiver rodando)
}
```

## Funcionalidades

### 1. Rastreamento Automático de Tempo

- **Início**: Quando um jogo é lançado, o sistema inicia automaticamente um contador
- **Monitoramento**: Verifica a cada 5 segundos se o processo ainda está ativo
- **Parada**: Quando o jogo fecha, o tempo é calculado e salvo automaticamente
- **Persistência**: Todos os dados são salvos em `sagile-app-data.json`

### 2. Sistema de Tags

- **Adicionar**: `window.addGameTag(gameId, "multiplayer")`
- **Remover**: `window.removeGameTag(gameId, "multiplayer")`
- **Tags sugeridas**: multiplayer, singleplayer, rpg, ação, aventura, estratégia

### 3. Filtros Inteligentes

#### Recente
- Ordena jogos por data de adição (mais recentes primeiro)
- Útil para ver os últimos jogos adicionados à biblioteca

#### Mais Jogados
- Ordena por tempo total jogado (decrescente)
- Mostra apenas jogos com tempo > 0 minutos

#### Multiplayer
- Filtra jogos que possuem a tag "multiplayer"
- Ideal para encontrar rapidamente jogos para jogar com amigos

### 4. Dados de Progresso

Exibe estatísticas gerais na seção inferior:

- **Jogo mais jogado**: Nome e tempo total
- **Total de jogos**: Quantidade na biblioteca
- **Tempo total**: Soma de todos os tempos jogados
- **Jogos Multiplayer**: Quantidade com tag multiplayer

## Arquivos do Sistema

### Backend (Node.js)

- **gameStats.js**: Módulo principal de estatísticas
  - Gerenciamento de dados
  - Contadores de tempo
  - Filtros e ordenação
  - Monitoramento de processos

### Frontend (Renderer)

- **gameStatsUI.js**: Interface do usuário
  - Renderização de jogos
  - Botões de filtro
  - Atualização de estatísticas
  - Integração com biblioteca

### Integração

- **main.js**: IPCs registrados
  - `gamestats:add-game`
  - `gamestats:add-tag`
  - `gamestats:remove-tag`
  - `gamestats:get-recent`
  - `gamestats:get-most-played`
  - `gamestats:get-multiplayer`
  - `gamestats:get-stats`
  - `gamestats:get-all`

- **preload.js**: APIs expostas
  - `window.sagileExtensions.addGame()`
  - `window.sagileExtensions.addTag()`
  - `window.sagileExtensions.removeTag()`
  - `window.sagileExtensions.getRecentGames()`
  - `window.sagileExtensions.getMostPlayedGames()`
  - `window.sagileExtensions.getMultiplayerGames()`
  - `window.sagileExtensions.getGameStats()`
  - `window.sagileExtensions.getAllGameStats()`

## Uso

### Adicionar Jogo Manualmente

```javascript
await window.sagileExtensions.addGame({
  nome: "GTA V",
  caminhoExe: "C:\\Games\\GTAV\\GTA5.exe",
  tags: ["multiplayer", "ação"]
});
```

### Adicionar Tag

```javascript
await window.sagileExtensions.addTag("gameId123", "rpg");
```

### Obter Jogos Mais Jogados

```javascript
const result = await window.sagileExtensions.getMostPlayedGames();
console.log(result.games); // Array ordenado por tempo
```

### Obter Estatísticas Gerais

```javascript
const result = await window.sagileExtensions.getGameStats();
console.log(result.stats);
// {
//   totalGames: 50,
//   totalPlaytime: 1200, // minutos
//   mostPlayedGame: { nome: "GTA V", tempo: "12h 35min" },
//   multiplayerCount: 15
// }
```

## Interface do Usuário

### Botões de Filtro

Localizados acima da grid de jogos:

- 📚 **Todos**: Exibe todos os jogos
- 🆕 **Recente**: Jogos adicionados recentemente
- 🔥 **Mais Jogados**: Ordenados por tempo de jogo
- 🎮 **Multiplayer**: Apenas jogos com tag multiplayer

### Cards de Progresso

Exibidos na seção "Dados de progresso":

1. **Jogo mais jogado**: Nome + tempo formatado
2. **Total de jogos**: Quantidade na biblioteca
3. **Tempo total jogado**: Soma formatada (ex: "25h 30min")
4. **Jogos Multiplayer**: Quantidade com a tag

### Badges de Tempo

Cada jogo na grid exibe um badge no canto inferior direito com o tempo jogado (se > 0).

### Tags Visuais

Tags aparecem abaixo do nome do jogo como pequenos badges coloridos.

## Tratamento de Erros

### Processo Fechado Inesperadamente

- O monitoramento detecta automaticamente quando o processo termina
- O tempo é salvo mesmo se o jogo crashar
- Não há perda de dados

### Processo Não Encontrado

- O contador para automaticamente
- Registra aviso no console
- Não afeta outros jogos em execução

### Falha ao Salvar

- Tenta novamente após 5 segundos
- Mantém dados em memória até conseguir salvar
- Registra erro no console para debug

## Formato de Armazenamento

Os dados são salvos em `sagile-app-data.json` dentro do perfil ativo:

```json
{
  "version": 3,
  "gameStats": {
    "Z3RhNS5leGU=": {
      "gameId": "Z3RhNS5leGU=",
      "nome": "GTA V",
      "caminhoExe": "C:\\Games\\GTAV\\GTA5.exe",
      "tags": ["multiplayer", "ação"],
      "dataAdicionado": 1704067200000,
      "tempoJogado": 755,
      "pid": null
    }
  }
}
```

## Performance

- **Monitoramento**: Verifica processos a cada 5 segundos (baixo impacto)
- **Salvamento**: Debounced para evitar I/O excessivo
- **Filtros**: Executados em memória (instantâneos)
- **Renderização**: Apenas jogos visíveis são renderizados

## Melhorias Futuras

1. **Gráficos**: Visualização de tempo jogado ao longo do tempo
2. **Metas**: Sistema de conquistas personalizadas
3. **Comparação**: Comparar tempo entre jogos
4. **Exportação**: Exportar estatísticas para CSV/JSON
5. **Sincronização**: Sync entre dispositivos via nuvem
6. **Sessões**: Histórico detalhado de cada sessão de jogo
7. **Notificações**: Alertas de tempo jogado (ex: "Você jogou 2h hoje")

## Compatibilidade

- **Windows**: ✅ Totalmente suportado
- **Linux**: ✅ Suportado (comando `ps` para monitoramento)
- **macOS**: ✅ Suportado (comando `ps` para monitoramento)

## Dependências

- Electron (IPC, process monitoring)
- Node.js fs (persistência)
- appState.js (gerenciamento de estado)

## Licença

Parte do projeto Eclipse-7 Launcher
