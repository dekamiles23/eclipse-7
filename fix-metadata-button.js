/**
 * Script para forçar atualização do botão de metadados
 * Execute este código no console do navegador (F12)
 */
(function() {
    'use strict';
    
    console.log('[Fix] Iniciando correção do botão de metadados...');
    
    // Aguarda o i18n estar disponível
    function fixMetadataButton() {
        if (!window.i18n || !window.i18n.getCurrentLanguage) {
            console.log('[Fix] Aguardando i18n...');
            setTimeout(fixMetadataButton, 100);
            return;
        }
        
        const currentLang = window.i18n.getCurrentLanguage();
        console.log('[Fix] Idioma atual:', currentLang);
        
        // Encontra o botão no modal de adicionar jogo
        const addGameButton = document.querySelector('#metadataSearchBtn');
        if (addGameButton) {
            const translation = window.i18n.t('modals.adicionarJogo.metadataButton');
            addGameButton.textContent = translation;
            console.log('[Fix] Botão "Adicionar Jogo" atualizado:', translation);
        }
        
        // Encontra o botão no modal de gerenciar metadados
        const manageMetadataButton = document.querySelector('#metaBatchBtn');
        if (manageMetadataButton) {
            const translation = window.i18n.t('modals.metadados.downloadButton');
            manageMetadataButton.textContent = translation;
            console.log('[Fix] Botão "Gerenciar Metadados" atualizado:', translation);
        }
        
        console.log('[Fix] Correção concluída!');
    }
    
    // Executa quando o DOM estiver pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', fixMetadataButton);
    } else {
        fixMetadataButton();
    }
    
    // Também executa quando o idioma mudar
    window.addEventListener('languageChanged', fixMetadataButton);
})();
