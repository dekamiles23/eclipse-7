/**
 * Eclipse-7 — Language Switcher Widget
 * Injeta o botão 🌐 no canto inferior direito.
 * A tradução do DOM é feita pelo i18n.js via data-i18n.
 */
(function () {
    'use strict';

    const LANGS = [
        { code: 'pt-BR', label: 'PT', full: 'Português (Brasil)' },
        { code: 'en-US', label: 'EN', full: 'English (US)' },
        { code: 'es-ES', label: 'ES', full: 'Español (España)' }
    ];

    function createSwitcher() {
        if (document.getElementById('i18n-switcher')) return;

        const style = document.createElement('style');
        style.textContent = `
            #i18n-switcher {
                position: fixed; bottom: 24px; right: 80px;
                z-index: 9100; display: flex; flex-direction: column;
                align-items: flex-end; gap: 6px;
            }
            #i18n-switcher-btn {
                background: rgba(26,31,58,0.92);
                border: 2px solid rgba(0,212,255,0.4); border-radius: 20px;
                color: var(--neon-blue, #00d4ff); font-size: 12px; font-weight: 700;
                padding: 6px 14px; cursor: pointer; letter-spacing: 1px;
                box-shadow: 0 0 12px rgba(0,212,255,0.2); transition: all 0.2s;
                display: flex; align-items: center; gap: 6px;
            }
            #i18n-switcher-btn:hover { background: rgba(0,212,255,0.15); }
            #i18n-switcher-menu {
                display: none; flex-direction: column; gap: 4px;
                background: rgba(26,31,58,0.97); border: 1px solid rgba(0,212,255,0.3);
                border-radius: 10px; padding: 6px;
                box-shadow: 0 8px 32px rgba(0,0,0,0.5); backdrop-filter: blur(12px);
            }
            #i18n-switcher-menu.open { display: flex; }
            .i18n-lang-option {
                background: none; border: 1px solid transparent; border-radius: 7px;
                color: var(--text-secondary, #a0a8c0); font-size: 13px; font-weight: 600;
                padding: 7px 16px; cursor: pointer; text-align: left;
                transition: all 0.15s; white-space: nowrap;
            }
            .i18n-lang-option:hover { background: rgba(0,212,255,0.12); color: var(--neon-blue,#00d4ff); border-color: rgba(0,212,255,0.3); }
            .i18n-lang-option.active { background: rgba(0,212,255,0.18); color: var(--neon-blue,#00d4ff); border-color: rgba(0,212,255,0.4); }
        `;
        document.head.appendChild(style);

        const wrapper = document.createElement('div');
        wrapper.id = 'i18n-switcher';

        const menu = document.createElement('div');
        menu.id = 'i18n-switcher-menu';

        LANGS.forEach(lang => {
            const btn = document.createElement('button');
            btn.className = 'i18n-lang-option';
            btn.dataset.lang = lang.code;
            btn.textContent = lang.full;
            btn.onclick = async () => {
                if (window.i18n) await window.i18n.setLanguage(lang.code);
                updateActiveState();
                menu.classList.remove('open');
            };
            menu.appendChild(btn);
        });

        const toggleBtn = document.createElement('button');
        toggleBtn.id = 'i18n-switcher-btn';
        toggleBtn.innerHTML = '🌐 <span id="i18n-current-label">PT</span>';
        toggleBtn.onclick = e => { e.stopPropagation(); menu.classList.toggle('open'); };

        wrapper.appendChild(menu);
        wrapper.appendChild(toggleBtn);
        document.body.appendChild(wrapper);

        document.addEventListener('click', e => {
            if (!wrapper.contains(e.target)) menu.classList.remove('open');
        });

        updateActiveState();
        window.addEventListener('languageChanged', updateActiveState);
    }

    function updateActiveState() {
        const current = (window.i18n && window.i18n.getCurrentLanguage())
            || localStorage.getItem('sagile_language') || 'pt-BR';
        const labelEl = document.getElementById('i18n-current-label');
        const found = LANGS.find(l => l.code === current);
        if (labelEl && found) labelEl.textContent = found.label;
        document.querySelectorAll('.i18n-lang-option').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.lang === current);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', createSwitcher);
    } else {
        createSwitcher();
    }
})();
