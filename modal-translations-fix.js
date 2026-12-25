/**
 * Script para adicionar traduções aos dropdowns dos modais
 * Executa após o carregamento do i18n
 */
(function() {
    'use strict';

    function translateModalDropdowns() {
        // Modal Adicionar Jogo - Classificação
        const ratingSelect = document.querySelector('#jogoClassificacao');
        if (ratingSelect) {
            const options = ratingSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.ratingSelect') : 'Selecione...';
            if (options[1]) options[1].textContent = '+12';
            if (options[2]) options[2].textContent = '+14';
            if (options[3]) options[3].textContent = '+16';
            if (options[4]) options[4].textContent = '+18';
        }

        // Modal Adicionar Jogo - Plataforma
        const platformSelect = document.querySelector('#jogoPlataforma');
        if (platformSelect) {
            const options = platformSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.platformSelect') : 'Selecione...';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.platformPS2') : 'PlayStation 2';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.platformPS1') : 'PlayStation 1';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.platformXbox') : 'Xbox';
            if (options[4]) options[4].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.platformGameCube') : 'GameCube';
            if (options[5]) options[5].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.platformPC') : 'PC';
        }

        // Modal Adicionar Jogo - Gênero
        const genreSelect = document.querySelector('#jogoGenero');
        if (genreSelect) {
            const options = genreSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.genreSelect') : 'Selecione...';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.genreAction') : 'Ação';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.genreAdventure') : 'Aventura';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.genreFighting') : 'Luta';
            if (options[4]) options[4].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.genreMartialArts') : 'Artes Marciais';
            if (options[5]) options[5].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.genreSports') : 'Esporte';
            if (options[6]) options[6].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.genreRPG') : 'RPG';
        }

        // Modal Adicionar Jogo - Status
        const statusSelect = document.querySelector('#jogoEstado');
        if (statusSelect) {
            const options = statusSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.statusSelect') : 'Selecione...';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.statusPlayed') : 'Jogado';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.statusNotPlayed') : 'Ainda não jogado';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.statusComplete') : 'Completo';
            if (options[4]) options[4].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.statusPlaying') : 'Em jogo';
        }

        // Modal Adicionar Jogo - Categoria
        const categorySelect = document.querySelector('#jogoCategoria');
        if (categorySelect) {
            const options = categorySelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.categorySelect') : 'Selecione...';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.categoryPremium') : 'Premium';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.categoryFree') : 'Gratuito';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.categoryDemo') : 'Demo';
        }

        // Modal Adicionar Jogo - Tipo de Execução
        const executionSelect = document.querySelector('#tipoExecucao');
        if (executionSelect) {
            const options = executionSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.actionSelect') : 'Selecione...';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.actionURL') : 'URL';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.actionEXE') : '.EXE';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.adicionarJogo.actionEmulated') : 'Emulado';
        }

        // Modal Editar Perfil - Pronomes
        const pronounSelect = document.querySelector('#profilePronoun');
        if (pronounSelect) {
            const options = pronounSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.editProfile.pronounSelect') : 'Selecione um pronome';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.editProfile.pronounHe') : 'Ele/Dele';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.editProfile.pronounShe') : 'Ela/Dela';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.editProfile.pronounThey') : 'Eles/Deles';
            if (options[4]) options[4].textContent = window.i18n ? window.i18n.t('modals.editProfile.pronounAny') : 'Qualquer um';
        }

        // Modal Editar Perfil - Gamer Tag
        const gamerTagSelect = document.querySelector('#profileGameTag');
        if (gamerTagSelect) {
            const options = gamerTagSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.editProfile.gamerTagNone') : 'Sem jogo selecionado';
        }

        // Modal Gráficos - API Gráfica
        const apiGraficaSelect = document.querySelector('#apiGrafica');
        if (apiGraficaSelect) {
            const options = apiGraficaSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = 'Directx12';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.graficos.apiDx11') : 'Directx11 (Padrão)';
            if (options[2]) options[2].textContent = 'Vulkan';
            if (options[3]) options[3].textContent = 'Software';
            if (options[4]) options[4].textContent = 'OpenGL';
            if (options[5]) options[5].textContent = window.i18n ? window.i18n.t('modals.graficos.apiNull') : 'Nulo';
        }

        // Modal Gráficos - Modo de Tela
        const modoTelaSelect = document.querySelector('#modoTela');
        if (modoTelaSelect) {
            const options = modoTelaSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.graficos.screenModeFullscreen') : 'Full Screen';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.graficos.screenModeBorderless') : 'Tela sem bordas';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.graficos.screenModeWindowed') : 'Modo Janela';
            if (options[3]) options[3].textContent = '640x480';
            if (options[4]) options[4].textContent = '800x600';
            if (options[5]) options[5].textContent = '1024x768';
            if (options[6]) options[6].textContent = window.i18n ? window.i18n.t('modals.graficos.screenMode720') : '1280x720 (padrão)';
            if (options[7]) options[7].textContent = '1366x768';
            if (options[8]) options[8].textContent = '1600x900';
            if (options[9]) options[9].textContent = '1920x1080';
        }

        // Modal Gráficos - Proporção de Tela
        const proporcaoTelaSelect = document.querySelector('#proporcaoTela');
        if (proporcaoTelaSelect) {
            const options = proporcaoTelaSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.graficos.aspectRatio169') : 'Windscreen 16:9';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.graficos.aspectRatio43') : 'Padrão 4:3';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.graficos.aspectRatioNative') : 'Nativo';
        }

        // Modal Gráficos - Filtragem Bilinear
        const filtroBilinearSelect = document.querySelector('#filtroBilinear');
        if (filtroBilinearSelect) {
            const options = filtroBilinearSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.graficos.bilinearSmooth') : 'Bilinear suave';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.graficos.bilinearSharp') : 'Bilinear nítido';
        }

        // Modal Gráficos - Resolução Interna
        const resolucaoInternaSelect = document.querySelector('#resolucaoInterna');
        if (resolucaoInternaSelect) {
            const options = resolucaoInternaSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.graficos.internalResNative') : 'Nativa console';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.graficos.internalRes720') : '2x - 720p';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.graficos.internalRes1080') : '3x - 1080p';
        }

        // Modal Gráficos - Filtragem de Textura
        const filtroTexturaSelect = document.querySelector('#filtroTextura');
        if (filtroTexturaSelect) {
            const options = filtroTexturaSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.graficos.textureFilterBilinear') : 'Bilinear';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.graficos.textureFilterForced') : 'Bilinear forçado';
        }

        // Modal Gráficos - Taxa de Ciclo
        const taxaCicloSelect = document.querySelector('#taxaCiclo');
        if (taxaCicloSelect) {
            const options = taxaCicloSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = '75%';
            if (options[1]) options[1].textContent = '100%';
            if (options[2]) options[2].textContent = '125%';
            if (options[3]) options[3].textContent = '150%';
            if (options[4]) options[4].textContent = '175%';
            if (options[5]) options[5].textContent = '200%';
            if (options[6]) options[6].textContent = '250%';
            if (options[7]) options[7].textContent = '300%';
        }

        // Modal Gráficos - Pulo de Ciclo
        const puloCicloSelect = document.querySelector('#puloCiclo');
        if (puloCicloSelect) {
            const options = puloCicloSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.graficos.cycleSkipDisabled') : 'Desativado';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.graficos.cycleSkipMin') : 'Overclock mínimo';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.graficos.cycleSkipMod') : 'Overclock moderado';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.graficos.cycleSkipMax') : 'Overclock máximo';
        }

        // Modal Controle - Porta do Controle
        const portaControleSelect = document.querySelector('#portaControle');
        if (portaControleSelect) {
            const options = portaControleSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.controle.port1') : 'Porta do Controle 1';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.controle.port2') : 'Porta do Controle 2';
            if (options[2]) options[2].textContent = window.i18n ? window.i18n.t('modals.controle.portUSB1') : 'Porta USB 1';
            if (options[3]) options[3].textContent = window.i18n ? window.i18n.t('modals.controle.portUSB2') : 'Porta USB 2';
        }

        // Modal Controle - Tipo de Controle
        const tipoControleSelect = document.querySelector('#tipoControle');
        if (tipoControleSelect) {
            const options = tipoControleSelect.querySelectorAll('option');
            if (options[0]) options[0].textContent = window.i18n ? window.i18n.t('modals.controle.deviceJoystick') : 'Joystick';
            if (options[1]) options[1].textContent = window.i18n ? window.i18n.t('modals.controle.deviceKeyboard') : 'Teclado';
        }
    }

    // Executa quando o idioma muda
    window.addEventListener('languageChanged', translateModalDropdowns);

    // Executa quando o DOM está pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', translateModalDropdowns);
    } else {
        translateModalDropdowns();
    }

    // Expõe a função globalmente para ser chamada quando necessário
    window.translateModalDropdowns = translateModalDropdowns;
})();
