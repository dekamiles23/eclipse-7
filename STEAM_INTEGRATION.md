# Integração Steam - Eclipse-7

## 📋 Visão Geral

Integração completa com a Steam que permite importar automaticamente todos os jogos instalados para a biblioteca do Eclipse-7.

## ✨ Funcionalidades

- ✅ Detecção automática da instalação da Steam
- ✅ Leitura de múltiplas bibliotecas Steam
- ✅ Importação de jogos com nome e App ID
- ✅ Capas automáticas via CDN da Steam
- ✅ Lançamento direto via protocolo steam://
- ✅ Feedback visual durante importação
- ✅ Suporte a Windows, Linux e macOS
- ✅ Tradução completa (PT-BR, EN-US, ES-ES)

## 🎮 Como Usar

### 1. Acessar Configurações

Abra o Eclipse-7 e navegue até:
```
Configurações → Biblioteca
```

### 2. Importar Jogos

Clique no botão **"Importar jogos da Steam"**

O sistema irá:
1. Detectar automaticamente a instalação da Steam
2. Ler todas as bibliotecas configuradas
3. Escanear os arquivos `appmanifest_*.acf`
4. Importar os jogos para a biblioteca

### 3. Visualizar na Biblioteca

Os jogos importados aparecerão na biblioteca principal com:
- Nome do jogo
- Capa oficial da Steam (header.jpg)
- Ícone identificador

### 4. Jogar

Clique no jogo para lançá-lo diretamente via Steam.

## 🔧 Arquivos Criados/Modificados

### Novos Arquivos

1. **steamService.js** - Serviço principal de integração
   - Detecção da Steam
   - Leitura de bibliotecas
   - Parse de arquivos VDF/ACF
   - Importação para biblioteca

2. **steamRenderer.js** - Renderização na UI
   - Geração de URLs de capas
   - Identificação de jogos Steam
   - Helpers para exibição

3. **STEAM_INTEGRATION.md** - Esta documentação

### Arquivos Modificados

1. **main.js**
   - Adicionado `require('./steamService')`
   - Registrado `registerSteamIpc()`
   - Handlers: `steam:import`, `steam:detect`

2. **preload.js**
   - Expostas APIs: `importSteamGames()`, `detectSteam()`

3. **launcherManager.js**
   - Suporte para protocolo `steam://`
   - Lançamento via `shell.openExternal()`

4. **configuracoes.html**
   - Seção "Biblioteca" adicionada
   - Botão de importação
   - Feedback visual de status

5. **i18n/pt-BR.json**
   - Traduções: `settings.steam.*`

6. **i18n/en-US.json**
   - Traduções: `settings.steam.*`

## 📁 Estrutura de Dados

### Item da Biblioteca (Steam)

```javascript
{
  path: "steam://run/730",        // Protocolo Steam
  type: "steam",                   // Tipo identificador
  title: "Counter-Strike 2",       // Nome do jogo
  displayName: "Counter-Strike 2", // Nome de exibição
  steamAppId: "730",               // App ID da Steam
  extension: ".steam",             // Extensão virtual
  hidden: false,                   // Visibilidade
  localCoverPath: null             // Sem capa local (usa CDN)
}
```

### URL da Capa

```
https://cdn.cloudflare.steamstatic.com/steam/apps/{APPID}/header.jpg
```

Exemplo:
```
https://cdn.cloudflare.steamstatic.com/steam/apps/730/header.jpg
```

## 🛠️ Detalhes Técnicos

### Detecção da Steam

**Windows:**
- `C:\Program Files (x86)\Steam`
- `C:\Program Files\Steam`

**Linux:**
- `~/.steam/steam`
- `~/.local/share/Steam`

**macOS:**
- `~/Library/Application Support/Steam`

### Leitura de Bibliotecas

1. Lê `steamapps/libraryfolders.vdf`
2. Parse do formato VDF (Valve Data Format)
3. Extrai caminhos de bibliotecas adicionais
4. Escaneia cada pasta `steamapps/`

### Parse de Jogos

Para cada `appmanifest_*.acf`:
```
AppState {
  "appid" "730"
  "name" "Counter-Strike 2"
  "installdir" "Counter-Strike Global Offensive"
}
```

Extrai:
- `appid` → Steam App ID
- `name` → Nome do jogo
- `installdir` → Pasta de instalação (não usado)

### Lançamento

```javascript
// Via Electron shell
shell.openExternal('steam://run/730');
```

O sistema operacional abre a Steam e inicia o jogo.

## ⚠️ Tratamento de Erros

### Steam não encontrada
```
Erro: "Steam não encontrada no sistema"
```
**Solução:** Instale a Steam ou verifique o caminho de instalação.

### Nenhum jogo encontrado
```
Erro: "Nenhum jogo encontrado na Steam"
```
**Solução:** Instale jogos via Steam ou verifique as bibliotecas.

### Caminho diferente
Se a Steam estiver em um caminho não padrão, o sistema tentará detectar automaticamente através das variáveis de ambiente.

## 🌐 Suporte a Idiomas

### Português (pt-BR)
```json
{
  "settings.steam.title": "Biblioteca",
  "settings.steam.label": "Importar jogos da Steam:",
  "settings.steam.importButton": "Importar jogos da Steam",
  "settings.steam.importing": "Importando...",
  "settings.steam.description": "Detecta automaticamente os jogos instalados na Steam"
}
```

### Inglês (en-US)
```json
{
  "settings.steam.title": "Library",
  "settings.steam.label": "Import Steam games:",
  "settings.steam.importButton": "Import Steam games",
  "settings.steam.importing": "Importing...",
  "settings.steam.description": "Automatically detects installed Steam games"
}
```

## 🔄 Fluxo de Importação

```
1. Usuário clica em "Importar jogos da Steam"
   ↓
2. Frontend chama api.importSteamGames()
   ↓
3. IPC: steam:import
   ↓
4. steamService.detectSteamPath()
   ↓
5. steamService.scanSteamGames()
   ↓
6. Para cada jogo:
   - Verifica se já existe (por path ou steamAppId)
   - Se não existe, adiciona à biblioteca
   ↓
7. scanner.saveLibrary()
   ↓
8. Retorna resultado: { ok, total, added, steamPath }
   ↓
9. Frontend exibe feedback:
   - "X jogo(s) encontrado(s), Y novo(s) adicionado(s)"
```

## 📊 Exemplo de Uso

```javascript
// Frontend (configuracoes.html)
async function importSteamGames() {
  const result = await api.importSteamGames();
  
  if (result.ok) {
    console.log(`${result.total} jogos encontrados`);
    console.log(`${result.added} novos jogos adicionados`);
    console.log(`Steam em: ${result.steamPath}`);
  } else {
    console.error(result.error);
  }
}
```

## 🎨 Renderização na UI

```javascript
// Usando steamRenderer.js
const item = {
  type: 'steam',
  steamAppId: '730',
  title: 'Counter-Strike 2'
};

// Obter URL da capa
const coverUrl = SteamRenderer.getCoverUrl(item);
// → "https://cdn.cloudflare.steamstatic.com/steam/apps/730/header.jpg"

// Verificar se é jogo Steam
const isSteam = SteamRenderer.isSteamGame(item);
// → true
```

## 🚀 Melhorias Futuras

- [ ] Cache de capas da Steam
- [ ] Sincronização de tempo de jogo
- [ ] Importação de conquistas Steam
- [ ] Detecção de atualizações de jogos
- [ ] Filtro por jogos Steam na biblioteca
- [ ] Integração com Steam Workshop
- [ ] Suporte a DLCs

## 📝 Notas

- Os jogos importados **não** são copiados ou movidos
- O Eclipse-7 apenas cria atalhos via protocolo `steam://`
- As capas são carregadas diretamente do CDN da Steam
- Não há limite de jogos importados
- A importação pode ser executada múltiplas vezes (não duplica)

## 🐛 Debug

Para debug, verifique o console do Electron:

```javascript
// Detectar Steam
const result = await api.detectSteam();
console.log('Steam encontrada:', result.ok);
console.log('Caminho:', result.path);

// Importar jogos
const importResult = await api.importSteamGames();
console.log('Resultado:', importResult);
```

## 📄 Licença

Integração desenvolvida para o Eclipse-7 Launcher.
