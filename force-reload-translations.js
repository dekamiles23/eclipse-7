/**
 * Script temporário para forçar recarregamento das traduções
 * Execute este script no console do navegador ou adicione ao index.html temporariamente
 */
(function() {
    'use strict';
    
    // Aguarda o i18n estar disponível
    function forceReload() {
        if (window.i18n && window.i18n.setLanguage) {
            const currentLang = window.i18n.getCurrentLanguage();
            console.log('[Force Reload] Recarregando idioma:', currentLang);
            
            // Força o recarregamento do idioma atual
            window.i18n.setLanguage(currentLang).then(() => {
                console.log('[Force Reload] Traduções recarregadas com sucesso!');
                
                // Atualiza o DOM manualmente
                window.i18n.updateDOM();
                
                // Se existir a função de tradução de modais, executa também
                if (window.translateModalDropdowns) {
                    window.translateModalDropdowns();
                }
            });
        } else {
            console.warn('[Force Reload] i18n ainda não está disponível, tentando novamente...');
            setTimeout(forceReload, 100);
        }
    }
    
    // Executa quando o DOM estiver pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', forceReload);
    } else {
        forceReload();
    }
})();
