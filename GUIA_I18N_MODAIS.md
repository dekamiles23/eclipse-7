# Guia de Internacionalização dos Modais - index.html

## ✅ Arquivos Criados

1. **i18n/modals-pt-BR.json** - Traduções em Português
2. **i18n/modals-en-US.json** - Traduções em Inglês  
3. **i18n/modals-es-ES.json** - Traduções em Espanhol
4. **i18n/pt-BR.json** - Atualizado com seção `modals`

## 📋 Como Aplicar as Traduções no HTML

### Padrão de Substituição

Para cada texto hardcoded dentro dos modais, substitua por:

```html
<!-- ANTES -->
<h2>Editar Perfil</h2>

<!-- DEPOIS -->
<h2 data-i18n="modals.editProfile.title">Editar Perfil</h2>
```

### Exemplos por Tipo de Elemento

#### 1. Títulos de Modais
```html
<!-- Modal Editar Perfil -->
<h2><i class="lucide lucide-edit"></i> <span data-i18n="modals.editProfile.title">Editar Perfil</span></h2>

<!-- Modal Dispositivos -->
<h2><i class="lucide lucide-smartphone"></i> <span data-i18n="modals.devices.title">Dispositivos</span></h2>
```

#### 2. Labels
```html
<!-- ANTES -->
<label>Nome:</label>

<!-- DEPOIS -->
<label data-i18n="modals.editProfile.nameLabel">Nome:</label>
```

#### 3. Placeholders
```html
<!-- ANTES -->
<input type="text" placeholder="Digite seu nome">

<!-- DEPOIS -->
<input type="text" data-i18n-placeholder="modals.editProfile.namePlaceholder" placeholder="Digite seu nome">
```

#### 4. Botões
```html
<!-- ANTES -->
<button class="btn-save">Salvar Perfil</button>

<!-- DEPOIS -->
<button class="btn-save" data-i18n="modals.editProfile.saveButton">Salvar Perfil</button>
```

#### 5. Options de Select
```html
<!-- ANTES -->
<option value="">Selecione...</option>

<!-- DEPOIS -->
<option value="" data-i18n="modals.adicionarJogo.ratingSelect">Selecione...</option>
```

#### 6. Textos em Parágrafos
```html
<!-- ANTES -->
<p>Conecte um controle e pressione qualquer botão para ver a reação.</p>

<!-- DEPOIS -->
<p data-i18n="modals.testeControle.description">Conecte um controle e pressione qualquer botão para ver a reação.</p>
```

## 🎯 Lista de Modais e suas Chaves

### Modal: Editar Perfil (#editProfileModal)
- `modals.editProfile.title` - Título
- `modals.editProfile.photoLabel` - Label da foto
- `modals.editProfile.photoHint` - Dica da foto
- `modals.editProfile.choosePhoto` - Botão escolher foto
- `modals.editProfile.nameLabel` - Label nome
- `modals.editProfile.namePlaceholder` - Placeholder nome
- `modals.editProfile.pronounLabel` - Label pronome
- `modals.editProfile.pronounSelect` - Select pronome
- `modals.editProfile.pronounHe` - Opção Ele/Dele
- `modals.editProfile.pronounShe` - Opção Ela/Dela
- `modals.editProfile.pronounThey` - Opção Eles/Deles
- `modals.editProfile.pronounAny` - Opção Qualquer um
- `modals.editProfile.gamerTagLabel` - Label tag gamer
- `modals.editProfile.gamerTagNone` - Sem jogo selecionado
- `modals.editProfile.saveButton` - Botão salvar
- `modals.editProfile.cancelButton` - Botão cancelar

### Modal: Editar Status (#editStatusModal)
- `modals.editStatus.title`
- `modals.editStatus.charCounter`
- `modals.editStatus.saveButton`
- `modals.editStatus.cancelButton`

### Modal: Dispositivos (#devicesModal)
- `modals.devices.title`
- `modals.devices.pcName`
- `modals.devices.pcStatus`
- `modals.devices.mobileName`
- `modals.devices.mobileStatus`

### Modal: Amigos (#friendsModal)
- `modals.friends.title`
- `modals.friends.addFriendsLabel`
- `modals.friends.addButton`
- `modals.friends.yourCodeLabel`
- `modals.friends.copyButton`
- `modals.friends.tabOnline`
- `modals.friends.tabAll`
- `modals.friends.tabRequests`
- `modals.friends.emptyMessage`

### Modal: Controle (#controlModal)
- `modals.control.title`
- `modals.control.playWithController`
- `modals.control.playWithKeyboard`

### Modal: Captura de Vídeo (#captureModal)
- `modals.capture.title`
- `modals.capture.keyHint`
- `modals.capture.keyLabel`
- `modals.capture.keyHintEnd`
- `modals.capture.resolutionLabel`
- `modals.capture.bitrateLabel`
- `modals.capture.audioLabel`
- `modals.capture.captureAudioLabel`
- `modals.capture.startRecording`
- `modals.capture.cancelButton`
- `modals.capture.recordingStatus`
- `modals.capture.recordingTime`

### Modal: Editor de Config (#editorConfigModal)
- `modals.editorConfig.title`
- `modals.editorConfig.configLabel`
- `modals.editorConfig.saveButton`
- `modals.editorConfig.cancelButton`

### Modal: Teste de Controle (#testeControleModal)
- `modals.testeControle.title`
- `modals.testeControle.description`
- `modals.testeControle.customizeButton`
- `modals.testeControle.customizeHint`
- `modals.testeControle.noController`
- `modals.testeControle.controllerLabel`

### Modal: Patches (#patchesModal)
- `modals.patches.title`
- `modals.patches.manualLabel`
- `modals.patches.addButton`
- `modals.patches.automaticLabel`
- `modals.patches.applyButton`

### Modal: Screenshots (#screenshotsModal)
- `modals.screenshots.title`
- `modals.screenshots.keyHint`
- `modals.screenshots.saveHint`
- `modals.screenshots.emptyMessage`

### Modal: Trapaças (#trapacasModal)
- `modals.trapacas.title`
- `modals.trapacas.codeLabel`
- `modals.trapacas.applyButton`
- `modals.trapacas.cancelButton`

### Modal: Plugins (#pluginsModal)
- `modals.plugins.title`
- `modals.plugins.importButton`

### Modal: Velocidade (#hackingSpeedModal)
- `modals.hackingSpeed.title`
- `modals.hackingSpeed.speedLabel`
- `modals.hackingSpeed.confirmButton`
- `modals.hackingSpeed.resetButton`

### Modal: Atualizações (#atualizacoesModal)
- `modals.atualizacoes.title`
- `modals.atualizacoes.checkLabel`
- `modals.atualizacoes.currentVersion`
- `modals.atualizacoes.versionLoading`
- `modals.atualizacoes.checkButton`
- `modals.atualizacoes.downloadButton`
- `modals.atualizacoes.installButton`
- `modals.atualizacoes.closeButton`

### Modal: Extensões (#extensoesModal)
- `modals.extensoes.title`
- `modals.extensoes.description`
- `modals.extensoes.emulatorsLabel`
- `modals.extensoes.removeButton`
- `modals.extensoes.nameLabel`
- `modals.extensoes.namePlaceholder`
- `modals.extensoes.exeLabel`
- `modals.extensoes.exePlaceholder`
- `modals.extensoes.browseButton`
- `modals.extensoes.extensionsLabel`
- `modals.extensoes.extensionsPlaceholder`
- `modals.extensoes.addButton`
- `modals.extensoes.scannerLabel`
- `modals.extensoes.scanFolderLabel`
- `modals.extensoes.scanFolderPlaceholder`
- `modals.extensoes.chooseFolderButton`
- `modals.extensoes.scanButton`
- `modals.extensoes.libraryLabel`
- `modals.extensoes.exeScanLabel`
- `modals.extensoes.exeScanDescription`
- `modals.extensoes.exeFolderLabel`
- `modals.extensoes.exeFolderPlaceholder`
- `modals.extensoes.scanExeButton`

### Modal: Gravações (#gravacaoModal)
- `modals.gravacao.title`
- `modals.gravacao.emptyTitle`
- `modals.gravacao.emptyHint`
- `modals.gravacao.emptyKey`
- `modals.gravacao.emptyHintEnd`

### Modal: Loja (#lojaModal)
- `modals.loja.title`
- `modals.loja.emptyTitle`
- `modals.loja.emptyHint`

### Modal: Ativar Código (#ativarCodigoModal)
- `modals.ativarCodigo.title`
- `modals.ativarCodigo.codeLabel`
- `modals.ativarCodigo.activateButton`
- `modals.ativarCodigo.cancelButton`

### Modal: Adicionar Jogo (#adicionarJogoModal)
- `modals.adicionarJogo.title`
- `modals.adicionarJogo.titleLabel`
- `modals.adicionarJogo.ratingLabel`
- `modals.adicionarJogo.ratingSelect`
- `modals.adicionarJogo.platformLabel`
- `modals.adicionarJogo.platformSelect`
- `modals.adicionarJogo.platformPS2`
- `modals.adicionarJogo.platformPS1`
- `modals.adicionarJogo.platformXbox`
- `modals.adicionarJogo.platformGameCube`
- `modals.adicionarJogo.platformPC`
- `modals.adicionarJogo.genreLabel`
- `modals.adicionarJogo.genreSelect`
- `modals.adicionarJogo.genreAction`
- `modals.adicionarJogo.genreAdventure`
- `modals.adicionarJogo.genreFighting`
- `modals.adicionarJogo.genreMartialArts`
- `modals.adicionarJogo.genreSports`
- `modals.adicionarJogo.genreRPG`
- `modals.adicionarJogo.developerLabel`
- `modals.adicionarJogo.publisherLabel`
- `modals.adicionarJogo.releaseDateLabel`
- `modals.adicionarJogo.seriesLabel`
- `modals.adicionarJogo.statusLabel`
- `modals.adicionarJogo.statusSelect`
- `modals.adicionarJogo.statusPlayed`
- `modals.adicionarJogo.statusNotPlayed`
- `modals.adicionarJogo.statusComplete`
- `modals.adicionarJogo.statusPlaying`
- `modals.adicionarJogo.ratingUserLabel`
- `modals.adicionarJogo.ratingUserPlaceholder`
- `modals.adicionarJogo.categoryLabel`
- `modals.adicionarJogo.categorySelect`
- `modals.adicionarJogo.categoryPremium`
- `modals.adicionarJogo.categoryFree`
- `modals.adicionarJogo.categoryDemo`
- `modals.adicionarJogo.synopsisLabel`
- `modals.adicionarJogo.coverLabel`
- `modals.adicionarJogo.coverFileButton`
- `modals.adicionarJogo.coverOnlineButton`
- `modals.adicionarJogo.coverPreview`
- `modals.adicionarJogo.hideLabel`
- `modals.adicionarJogo.folderLabel`
- `modals.adicionarJogo.browseButton`
- `modals.adicionarJogo.actionLabel`
- `modals.adicionarJogo.actionSelect`
- `modals.adicionarJogo.actionURL`
- `modals.adicionarJogo.actionEXE`
- `modals.adicionarJogo.actionEmulated`
- `modals.adicionarJogo.executableButton`
- `modals.adicionarJogo.metadataButton`
- `modals.adicionarJogo.metadataHint`
- `modals.adicionarJogo.saveButton`
- `modals.adicionarJogo.cancelButton`

### Modal: Metadados (#metadadosModal)
- `modals.metadados.title`
- `modals.metadados.description`
- `modals.metadados.modeMissing`
- `modals.metadados.modeAll`
- `modals.metadados.downloadButton`
- `modals.metadados.searching`
- `modals.metadados.progressLabel`

### Modal: Gráficos (#graficosModal)
- `modals.graficos.title`
- `modals.graficos.tabScreen`
- `modals.graficos.tabRendering`
- `modals.graficos.apiLabel`
- `modals.graficos.adapterLabel`
- `modals.graficos.screenModeLabel`
- `modals.graficos.aspectRatioLabel`
- `modals.graficos.aspectRatio169`
- `modals.graficos.aspectRatio43`
- `modals.graficos.aspectRatioNative`
- `modals.graficos.bilinearLabel`
- `modals.graficos.bilinearSmooth`
- `modals.graficos.bilinearSharp`
- `modals.graficos.forceWindscreen`
- `modals.graficos.antiBlur`
- `modals.graficos.internalResLabel`
- `modals.graficos.internalResNative`
- `modals.graficos.internalRes720`
- `modals.graficos.internalRes1080`
- `modals.graficos.textureFilterLabel`
- `modals.graficos.textureFilterBilinear`
- `modals.graficos.textureFilterForced`
- `modals.graficos.emulationLabel`
- `modals.graficos.speedLabel`
- `modals.graficos.forceLabel`
- `modals.graficos.cycleRateLabel`
- `modals.graficos.cycleSkipLabel`
- `modals.graficos.cycleSkipDisabled`
- `modals.graficos.cycleSkipMin`
- `modals.graficos.cycleSkipMod`
- `modals.graficos.cycleSkipMax`
- `modals.graficos.framesLabel`
- `modals.graficos.skipFrames`
- `modals.graficos.enableVsync`
- `modals.graficos.ignoreDuplicates`
- `modals.graficos.saveButton`
- `modals.graficos.closeButton`

### Modal: Áudio (#audioModal)
- `modals.audio.title`
- `modals.audio.driversLabel`
- `modals.audio.driverLabel`
- `modals.audio.volumeLabel`
- `modals.audio.saveButton`
- `modals.audio.closeButton`

### Modal: Pasta de Jogos (#pastaJogosModal)
- `modals.pastaJogos.title`
- `modals.pastaJogos.selectLabel`
- `modals.pastaJogos.browseButton`
- `modals.pastaJogos.emptyMessage`
- `modals.pastaJogos.saveButton`
- `modals.pastaJogos.closeButton`

### Modal: Controle (#controleModal)
- `modals.controle.title`
- `modals.controle.portLabel`
- `modals.controle.port1`
- `modals.controle.port2`
- `modals.controle.portUSB1`
- `modals.controle.portUSB2`
- `modals.controle.deviceLabel`
- `modals.controle.deviceJoystick`
- `modals.controle.deviceKeyboard`
- `modals.controle.notConnected`
- `modals.controle.shortcuts`
- `modals.controle.dpadUp`
- `modals.controle.dpadDown`
- `modals.controle.dpadLeft`
- `modals.controle.dpadRight`
- `modals.controle.buttonA`
- `modals.controle.buttonB`
- `modals.controle.buttonX`
- `modals.controle.buttonY`
- `modals.controle.buttonL1`
- `modals.controle.buttonR1`
- `modals.controle.buttonL2`
- `modals.controle.buttonR2`
- `modals.controle.buttonStart`
- `modals.controle.buttonSelect`
- `modals.controle.enableMouse`
- `modals.controle.inputXinput`
- `modals.controle.profileLabel`
- `modals.controle.newProfileLabel`
- `modals.controle.newProfilePlaceholder`
- `modals.controle.newProfileButton`
- `modals.controle.applyProfileButton`
- `modals.controle.currentProfile`

### Modal: Biblioteca (#bibliotecaModal)
- `modals.biblioteca.title`
- `modals.biblioteca.closeButton`

### Modal: Conquistas (#conquistasModal)
- `modals.conquistas.title`
- `modals.conquistas.description`
- `modals.conquistas.updateButton`
- `modals.conquistas.closeButton`

### Modal: Cartões de Memória (#cartoesMemoriaModal)
- `modals.cartoesMemoria.title`
- `modals.cartoesMemoria.memoryCardsLabel`
- `modals.cartoesMemoria.selectedCardLabel`
- `modals.cartoesMemoria.createButton`
- `modals.cartoesMemoria.importButton`

### Modal: Online (#onlineModal)
- `modals.online.title`
- `modals.online.lanLabel`
- `modals.online.networkCodeLabel`
- `modals.online.networkCodePlaceholder`
- `modals.online.onlineLabel`
- `modals.online.emptyRooms`
- `modals.online.saveButton`
- `modals.online.closeButton`

### Modal: Atalhos (#atalhosModal)
- `modals.atalhos.title`
- `modals.atalhos.pause`
- `modals.atalhos.play`
- `modals.atalhos.saveState`
- `modals.atalhos.turbo`
- `modals.atalhos.fpsLimit`
- `modals.atalhos.screenshot`
- `modals.atalhos.achievements`
- `modals.atalhos.saveButton`
- `modals.atalhos.closeButton`

### Modal: BIOS (#biosModal)
- `modals.bios.title`
- `modals.bios.selectLabel`
- `modals.bios.usaLabel`
- `modals.bios.euLabel`
- `modals.bios.japLabel`
- `modals.bios.browseButton`
- `modals.bios.saveButton`
- `modals.bios.closeButton`

### Modal: Prévia de Metadados (#metadataPreviewModal)
- `modals.metadataPreview.title`
- `modals.metadataPreview.loading`
- `modals.metadataPreview.chooseLabel`
- `modals.metadataPreview.titleLabel`
- `modals.metadataPreview.genreLabel`
- `modals.metadataPreview.releaseLabel`
- `modals.metadataPreview.descriptionLabel`
- `modals.metadataPreview.cancelButton`
- `modals.metadataPreview.applyButton`
- `modals.metadataPreview.notFoundTitle`
- `modals.metadataPreview.notFoundMessage`
- `modals.metadataPreview.closeButton`

### Modal: Caixa de Notificações (#notifBoxModal)
- `modals.notifBox.title`
- `modals.notifBox.betaWarning`
- `modals.notifBox.versionLabel`
- `modals.notifBox.versionLoading`

### Modal: Trocar Perfil (#profileSwitcherModal)
- `modals.profileSwitcher.title`
- `modals.profileSwitcher.manageButton`
- `modals.profileSwitcher.closeButton`

## 🔧 Sistema i18n Já Configurado

O sistema i18n já está configurado e funcionando. Ele:

1. ✅ Carrega automaticamente o idioma salvo
2. ✅ Atualiza todos os elementos com `data-i18n`
3. ✅ Suporta placeholders com `data-i18n-placeholder`
4. ✅ Suporta títulos com `data-i18n-title`
5. ✅ Atualiza options de select automaticamente

## 🚀 Próximos Passos

1. Aplicar os atributos `data-i18n` em todos os modais do index.html
2. Testar a troca de idiomas
3. Verificar se todos os textos estão sendo traduzidos corretamente
4. Ajustar traduções conforme necessário

## 📝 Notas Importantes

- ⚠️ NÃO altere a lógica do programa
- ⚠️ NÃO remova código fora dos modais
- ⚠️ Mantenha os textos originais como fallback
- ✅ O sistema i18n já atualiza automaticamente ao trocar idioma
- ✅ Os arquivos en-US.json e es-ES.json também precisam ser mesclados com seus respectivos arquivos principais
