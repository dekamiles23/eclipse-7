(function () {
    const PROFILE_KEY = 'sagile_profile';

    function getProfile() {
        try { return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}; } catch { return {}; }
    }

    function applyAvatar() {
        const profile = getProfile();
        const avatar = profile.avatar || null;
        const name = profile.name || 'RODRIGO';

        // Nome
        document.querySelectorAll('.username, .user-info .username').forEach(el => {
            el.textContent = name;
        });

        // Avatar: gerencia img#navUserAvatar e div#navUserAvatarFallback
        const img = document.getElementById('navUserAvatar');
        const fallback = document.getElementById('navUserAvatarFallback');

        if (avatar && img) {
            // Tem imagem: mostra img, esconde fallback
            img.src = avatar;
            img.style.display = 'block';
            if (fallback) fallback.style.display = 'none';
        } else {
            // Sem imagem: esconde img, mostra fallback
            if (img) img.style.display = 'none';
            if (fallback) fallback.style.display = 'flex';
        }
    }

    // Aplica ao carregar
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyAvatar);
    } else {
        applyAvatar();
    }

    // Escuta mudanças no localStorage (quando outra aba/página salva o perfil)
    window.addEventListener('storage', function (e) {
        if (e.key === PROFILE_KEY) applyAvatar();
    });

    // Expõe para que script.js possa chamar após salvar
    window.syncProfileAvatar = applyAvatar;
})();
