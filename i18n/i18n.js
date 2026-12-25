/**
 * Eclipse-7 i18n Engine
 * Sistema de internacionalizacao profissional
 */
(function() {
    'use strict';

    const I18N_STORAGE_KEY = 'sagile_language';
    const DEFAULT_LANG = 'pt-BR';
    const AVAILABLE_LANGS = ['pt-BR', 'en-US', 'es-ES'];

    // Captura o caminho base AGORA, enquanto currentScript ainda está disponível
    const _scriptBase = document.currentScript
        ? document.currentScript.src.replace(/\/[^\/]*$/, '/')
        : null;

    let _translations = {};
    let _currentLang = DEFAULT_LANG;

    /**
     * Obtem o idioma salvo ou o padrao
     */
    function getSavedLanguage() {
        try {
            const saved = localStorage.getItem(I18N_STORAGE_KEY);
            if (saved && AVAILABLE_LANGS.includes(saved)) return saved;
        } catch (e) {}
        return DEFAULT_LANG;
    }

    /**
     * Salva o idioma selecionado
     */
    function saveLanguage(lang) {
        try {
            localStorage.setItem(I18N_STORAGE_KEY, lang);
        } catch (e) {}
    }

/**
     * Carrega as traducoes de um arquivo JSON
     */
    async function loadTranslations(lang) {
        try {
            // Usa o caminho capturado na inicialização; fallback para baseURI
            const basePath = _scriptBase
                || (document.baseURI || location.href).replace(/\/[^\/]*$/, '/');
            const url = new URL(`${lang}.json`, basePath).href;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Failed to load translations');
            _translations = await response.json();
            _currentLang = lang;
            return true;
        } catch (err) {
            console.error('[i18n] Error loading translations:', err);
            // Fallback: tenta carregar pt-BR
            if (lang !== DEFAULT_LANG) {
                return loadTranslations(DEFAULT_LANG);
            }
            return false;
        }
    }

    /**
     * Resolve uma chave aninhada no objeto de traducoes
     */
    function resolveKey(obj, key) {
        const keys = key.split('.');
        let value = obj;
        for (const k of keys) {
            if (value && typeof value === 'object' && k in value) {
                value = value[k];
            } else {
                return undefined;
            }
        }
        return value;
    }

    /**
     * Interpola variaveis em uma string de traducao
     */
    function interpolate(str, params) {
        if (!params || typeof str !== 'string') return str;
        return str.replace(/\{\{(\w+)\}\}/g, (match, key) => {
            return params[key] !== undefined ? params[key] : match;
        });
    }

    /**
     * Traduz uma chave, com suporte a parametros
     */
    function t(key, params) {
        const value = resolveKey(_translations, key);
        if (value === undefined) {
            console.warn(`[i18n] Missing translation: ${key}`);
            return key;
        }
        if (typeof value === 'string') {
            return interpolate(value, params);
        }
        return key;
    }

    /**
     * Atualiza todos os elementos com data-i18n no DOM
     */
    function updateDOM() {
        // Atualiza textos
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            const attr = el.getAttribute('data-i18n-attr');
            const translation = t(key);
            if (attr) {
                el.setAttribute(attr, translation);
            } else {
                el.textContent = translation;
            }
        });

        // Atualiza elementos com data-i18n-modal (compatibilidade)
        document.querySelectorAll('[data-i18n-modal]').forEach(el => {
            const key = el.getAttribute('data-i18n-modal');
            const translation = t(key);
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.placeholder = translation;
            } else {
                el.textContent = translation;
            }
        });

        // Atualiza opções de dropdown
        document.querySelectorAll('option[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            el.textContent = t(key);
        });

        // Atualiza placeholders
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            el.placeholder = t(key);
        });

        // Atualiza titles
        document.querySelectorAll('[data-i18n-title]').forEach(el => {
            const key = el.getAttribute('data-i18n-title');
            el.title = t(key);
        });
    }

    /**
     * Muda o idioma atual e atualiza a interface
     */
    async function setLanguage(lang) {
        if (!AVAILABLE_LANGS.includes(lang)) {
            console.error(`[i18n] Unsupported language: ${lang}`);
            return false;
        }
        const success = await loadTranslations(lang);
        if (success) {
            saveLanguage(lang);
            updateDOM();
            // Dispara evento para que outros scripts saibam que o idioma mudou
            window.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang } }));
            return true;
        }
        return false;
    }

    /**
     * Retorna o idioma atual
     */
    function getCurrentLanguage() {
        return _currentLang;
    }

    /**
     * Inicializa o sistema i18n
     */
    async function init() {
        const lang = getSavedLanguage();
        await loadTranslations(lang);
        updateDOM();
    }

    // Expoe a API global
    window.i18n = {
        t,
        setLanguage,
        getCurrentLanguage,
        updateDOM,
        AVAILABLE_LANGS
    };

    // Inicializa quando o DOM estiver pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
