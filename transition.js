// ===================== FADE TRANSITION =====================

document.addEventListener('DOMContentLoaded', () => {
    const fade = document.getElementById('pageFade');
    if (!fade) return;
    fade.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => {
        fade.style.transition = 'opacity 0.5s ease';
        fade.style.opacity = '0';
        fade.addEventListener('transitionend', () => fade.style.display = 'none', { once: true });
    }));
});

function navigateFade(url) {
    const fade = document.getElementById('pageFade');
    if (!fade) { window.location.href = url; return; }
    fade.style.transition = 'none';
    fade.style.display = 'block';
    fade.style.opacity = '0';
    fade.style.pointerEvents = 'all';
    // Força reflow antes de iniciar a transição
    void fade.offsetWidth;
    fade.style.transition = 'opacity 0.4s ease';
    fade.style.opacity = '1';
    var done = false;
    function go() {
        if (done) return;
        done = true;
        window.location.href = url;
    }
    fade.addEventListener('transitionend', go, { once: true });
    // Fallback: se transitionend não disparar em 600ms, navega mesmo assim
    setTimeout(go, 600);
}

function navigateWithLogo(url) {
    navigateFade(url);
}
