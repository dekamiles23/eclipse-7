/**
 * theme.js — Aplica o tema salvo no localStorage em qualquer página.
 * Incluir este script em todos os HTMLs que precisam respeitar o tema.
 * O tema só pode ser ALTERADO pelo index.html — aqui só é LIDO e aplicado.
 */
(function () {
    const ALL_THEMES = [
        'theme-light',
        'theme-cerejeira',
        'theme-alienigena',
        'theme-midnight',
        'theme-rubi',
        'theme-classico',
        'theme-solaris',
    ];

    function applyThemeFromStorage() {
        try {
            const val = localStorage.getItem('sagile_theme') || 'escuro';
            ALL_THEMES.forEach(t => document.body.classList.remove(t));
            document.querySelectorAll('.navbar, .console-nav').forEach(el => el.style.borderBottomColor = '');

            if      (val === 'claro')      document.body.classList.add('theme-light');
            else if (val === 'cerejeira')  document.body.classList.add('theme-cerejeira');
            else if (val === 'alienigena') document.body.classList.add('theme-alienigena');
            else if (val === 'midnight')   document.body.classList.add('theme-midnight');
            else if (val === 'rubi')       document.body.classList.add('theme-rubi');
            else if (val === 'classico')   document.body.classList.add('theme-classico');
            else if (val === 'solaris')    document.body.classList.add('theme-solaris');
            // 'escuro' é o padrão — sem classe extra
        } catch (_) {}
    }

function applyCustomBackground() {
    try {
        const savedBg = localStorage.getItem('customBackground');
        const bgElement = document.querySelector('[data-bg-overlay]');
        
        if (savedBg && bgElement) {
            bgElement.style.backgroundImage = `url('${savedBg}')`;
        }
    } catch (_) {}
}

// Aplica imediatamente (antes do DOMContentLoaded para evitar flash)
applyThemeFromStorage();
applyCustomBackground();

// Reaplica ao carregar o DOM (garante que elementos dinâmicos também recebem)
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
        applyThemeFromStorage();
        applyCustomBackground();
    });
}

// Escuta mudanças de localStorage de outras abas/janelas
window.addEventListener('storage', function (e) {
    if (e.key === 'sagile_theme') applyThemeFromStorage();
    if (e.key === 'customBackground') applyCustomBackground();
});
})();
