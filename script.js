// ===================== SOM DE BOTÃO =====================
(function () {
    var _btnAudio = null;
    function playBtnSound() {
        if (!_btnAudio) {
            _btnAudio = new Audio('button2.mp3');
            _btnAudio.volume = 0.5;
        }
        _btnAudio.currentTime = 0;
        _btnAudio.play().catch(function () {});
    }
    document.addEventListener('click', function (e) {
        var t = e.target;
        if (
            t.tagName === 'BUTTON' ||
            t.tagName === 'A' ||
            t.closest('button') ||
            t.closest('a') ||
            t.classList.contains('dropdown-item') ||
            t.classList.contains('nav-btn') ||
            t.classList.contains('modal-close') ||
            t.classList.contains('cover-tile') ||
            t.classList.contains('home-app-library-tile')
        ) {
            playBtnSound();
        }
    }, true);
})();

// ===================== PERFIL SINCRONIZADO =====================
const PROFILE_KEY = 'sagile_profile';
let editingPresence = null;

function normalizePresence(value) {
    const key = String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const aliases = {
        online: 'online', active: 'online', disponivel: 'online', disponível: 'online',
        away: 'away', ausente: 'away', idle: 'away',
        dnd: 'dnd', do_not_disturb: 'dnd', nao_perturbar: 'dnd', não_perturbar: 'dnd',
        invisible: 'invisible', invisivel: 'invisible', offline: 'offline'
    };
    return aliases[key] || null;
}

function getProfile() {
    const defaults = { name: 'RODRIGO', avatar: null, presence: 'online' };
    try {
        const saved = JSON.parse(localStorage.getItem(PROFILE_KEY)) || {};
        return { ...defaults, ...saved, presence: normalizePresence(saved.presence) || 'online' };
    } catch {
        return { ...defaults };
    }
}

function renderPresencePicker() {
    const selected = editingPresence || getProfile().presence || 'online';
    document.querySelectorAll('#presencePicker [data-presence]').forEach(button => {
        const active = button.dataset.presence === selected;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
        button.setAttribute('aria-checked', String(active));
    });
}

function selectPresenceOption(value) {
    editingPresence = normalizePresence(value) || 'online';
    renderPresencePicker();
}

async function syncPresenceOnline(presence, refresh = true) {
    const session = localStorage.getItem('eclipse7_supabase_session');
    if (!session || !window.sagileExtensions?.socialPresence) return;

    const result = await window.sagileExtensions.socialPresence(session, presence);
    if (!result?.ok) throw new Error(result?.error || 'Não foi possível sincronizar a presença.');
    if (refresh && typeof refreshSocial === 'function') await refreshSocial();
}

function saveProfileData(data) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(data));
}

function applyProfileToPage() {
    const profile = getProfile();
    document.querySelectorAll('.username, #usernameDisplay, #navUsernameBelow').forEach(el => {
        el.textContent = profile.name;
    });
    const navAvatar = document.getElementById('navUserAvatar');
    const navFallback = document.getElementById('navUserAvatarFallback');
    if (profile.avatar) {
        if (navAvatar) { navAvatar.src = profile.avatar; navAvatar.style.display = ''; }
        if (navFallback) navFallback.style.display = 'none';
        const preview = document.getElementById('editProfileAvatarPreview');
        if (preview) preview.src = profile.avatar;
    } else {
        if (navAvatar) navAvatar.style.display = 'none';
        if (navFallback) navFallback.style.display = '';
    }
    const nameInput = document.getElementById('profileName');
    if (nameInput) nameInput.value = profile.name;
    renderPresencePicker();
}

// ===================== FECHAMENTO GRADUAL DO ECLIPSE-7 =====================

if (window.sagileWindow) {
    window.sagileWindow.onCloseFadeRequest(() => {
        const fade = document.getElementById('sagileBootFade');

        if (!fade) {
            window.sagileWindow.notifyCloseFadeDone();
            return;
        }

        fade.hidden = false;
        fade.setAttribute('aria-hidden', 'false');

        // Garante que a transição comece a partir da tela transparente.
        fade.classList.add('sagile-boot-fade--hidden');
        void fade.offsetWidth;

        fade.classList.remove('sagile-boot-fade--hidden');

        const finishFade = () => {
            window.sagileWindow.notifyCloseFadeDone();
        };

        fade.addEventListener('transitionend', finishFade, { once: true });

        // Segurança caso transitionend não seja disparado.
        setTimeout(finishFade, 800);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    editingPresence = getProfile().presence;
    applyProfileToPage();
    if (localStorage.getItem('eclipse7_supabase_session') && window.sagileExtensions?.socialPresence) {
        syncPresenceOnline(editingPresence, false).catch(() => {});
    }
    renderHomeLibrary();
    updateCarousel();
    const refreshLibraryViews = () => {
        renderHomeLibrary();
        if (document.getElementById('bibliotecaModal')?.style.display === 'flex') loadLibraryItems();
    };
    window.sagileExtensions?.onGameSessionEnded?.(refreshLibraryViews);
    window.sagileExtensions?.onLibraryUpdated?.(refreshLibraryViews);
    // BGM
    const bgm = document.getElementById('bgm');
    if (bgm) bgm.volume = 0.3;
    // Carregar idioma salvo
    loadSavedLanguage();
});

// ===================== SEÇÕES (index.html) =====================
function showSection(sectionId) {
    document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const section = document.getElementById(sectionId);
    if (section) section.classList.add('active');
    const btn = document.querySelector(`.nav-btn[data-section="${sectionId}"]`);
    if (btn) btn.classList.add('active');
}

function goToHome() { showSection('sistema'); }

// ===================== DROPDOWN DE PERFIL =====================
function toggleProfileDropdown() {
    const dropdown = document.getElementById('profileDropdown');
    if (dropdown) dropdown.classList.toggle('show');
}

document.addEventListener('click', function (event) {
    const container = document.querySelector('.user-avatar-container');
    const dropdown = document.getElementById('profileDropdown');
    if (container && dropdown && !container.contains(event.target)) {
        dropdown.classList.remove('show');
    }
});

// ===================== MODAL HELPERS =====================
function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.style.display = 'flex';
}
function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.style.display = 'none';
}

// ===================== EDITAR PERFIL =====================
function editProfile(event) {
    if (event) event.preventDefault();
    editingPresence = getProfile().presence;
    applyProfileToPage();
    renderPresencePicker();
    openModal('editProfileModal');

    // Setup avatar picker
    const avatarBtn = document.getElementById('editProfileAvatarBtn');
    const avatarInput = document.getElementById('editProfileAvatarInput');
    if (avatarBtn && avatarInput) {
        avatarBtn.onclick = () => avatarInput.click();
        avatarInput.onchange = function () {
            const file = this.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = e => {
                const preview = document.getElementById('editProfileAvatarPreview');
                if (preview) preview.src = e.target.result;
            };
            reader.readAsDataURL(file);
        };
    }
    toggleProfileDropdown();
}

function closeEditProfileModal() { closeModal('editProfileModal'); }

async function saveProfile() {
    const name = (document.getElementById('profileName')?.value || '').trim();
    const preview = document.getElementById('editProfileAvatarPreview');
    const profile = getProfile();
    if (name && window.sagileExtensions) {
        try {
            const active = await window.sagileExtensions.getActiveProfile();
            if (!active.ok || !active.profile) throw new Error('Perfil ativo não encontrado.');
            const result = await window.sagileExtensions.renameProfile(active.profile.id, name);
            if (!result.ok) throw new Error(result.error || 'Não foi possível salvar o nick.');
            _currentProfile = result.profile;
        } catch (err) { showToast(err.message, 'error'); return; }
    }
    if (name) profile.name = name.toUpperCase();
    if (preview && preview.src && !preview.src.endsWith('undefined')) profile.avatar = preview.src;
    profile.presence = normalizePresence(editingPresence || profile.presence) || 'online';
    editingPresence = profile.presence;
    saveProfileData(profile);
    applyProfileToPage();
    if (typeof window.syncProfileAvatar === 'function') window.syncProfileAvatar();
    closeEditProfileModal();

    try {
        await syncPresenceOnline(profile.presence);
    } catch (err) {
        showToast(`Perfil salvo, mas a presença online não foi atualizada: ${err.message}`, 'error');
    }
}

// ===================== EDITAR STATUS =====================
function editStatus(event) {
    if (event) event.preventDefault();
    openModal('editStatusModal');
    const statusEl = document.getElementById('userStatusText');
    const textarea = document.getElementById('statusText');
    if (textarea && statusEl) textarea.value = statusEl.textContent;
    toggleProfileDropdown();
}

function closeEditStatusModal() { closeModal('editStatusModal'); }

function saveStatus() {
    const text = (document.getElementById('statusText')?.value || '').trim();
    if (text) {
        document.querySelectorAll('#userStatusText, .user-status').forEach(el => el.textContent = text);
    }
    closeEditStatusModal();
}

// Contador de caracteres do status
document.addEventListener('DOMContentLoaded', () => {
    const textarea = document.getElementById('statusText');
    const counter = document.getElementById('charCount');
    if (textarea && counter) {
        textarea.addEventListener('input', () => { counter.textContent = textarea.value.length; });
    }
});

// ===================== DISPOSITIVOS =====================
function manageDevices(event) {
    if (event) event.preventDefault();
    openModal('devicesModal');
    toggleProfileDropdown();
}
function closeDevicesModal() { closeModal('devicesModal'); }

// ===================== DISCORD PRESENCE =====================
function toggleDiscordPresence(event) {
    if (event) event.preventDefault();
    const toggleState = document.querySelector('.toggle-state');
    if (toggleState) toggleState.textContent = toggleState.textContent === 'ON' ? 'OFF' : 'ON';
    toggleProfileDropdown();
}

// ===================== SISTEMA - MODAIS =====================
function openControlModal() { openModal('controlModal'); }
function closeControlModal() { closeModal('controlModal'); }

function openCaptureModal() { openModal('captureModal'); }
function closeCaptureModal() { closeModal('captureModal'); }

function selectControl(type) {
    document.querySelectorAll('.control-option').forEach(o => o.classList.remove('selected'));
    document.querySelectorAll('.control-indicator').forEach(i => i.classList.remove('selected'));
    const option = document.querySelector(`.control-option[onclick*="${type}"]`);
    const indicator = document.getElementById(`indicator-${type}`);
    if (option) option.classList.add('selected');
    if (indicator) indicator.classList.add('selected');
}

// ===================== RESOLUÇÃO E ESCALA DA INTERFACE =====================
function displaySettingsMessage(key, fallback, params = {}) {
    let message = fallback;
    if (window.i18n) {
        const translated = window.i18n.t(key);
        if (translated && translated !== key) message = translated;
    }
    return message.replace(/\{\{(\w+)\}\}/g, (match, name) => params[name] ?? match);
}

function syncDisplaySettingsControls(settings = {}) {
    const source = settings || {};
    const resolution = typeof source.resolution === 'string' ? source.resolution : '';
    const scale = Number(source.scale);
    const validScale = Number.isFinite(scale) && scale >= 0.5 && scale <= 2;

    if (resolution) {
        ['resolutionSelect', 'modoTela'].forEach(id => {
            const el = document.getElementById(id);
            if (el && Array.from(el.options || []).some(option => option.value === resolution)) {
                el.value = resolution;
            }
        });
    }

    if (validScale) {
        const scaleSelect = document.getElementById('interfaceScaleSelect');
        const value = String(scale);
        if (scaleSelect && Array.from(scaleSelect.options || []).some(option => option.value === value)) {
            scaleSelect.value = value;
        }
    }

    try {
        if (resolution) localStorage.setItem('sagile_resolution', resolution);
        if (validScale) localStorage.setItem('sagile_interface_scale', String(scale));
    } catch (_) {}
}

async function refreshDisplaySettingsControls() {
    const api = window.sagileExtensions;
    if (!api || typeof api.getDisplaySettings !== 'function') {
        let saved = {};
        try {
            const scale = localStorage.getItem('sagile_interface_scale');
            saved = {
                resolution: localStorage.getItem('sagile_resolution') || '',
                scale: scale ? Number(scale) : undefined
            };
        } catch (_) {}
        syncDisplaySettingsControls(saved);
        return;
    }

    try {
        const result = await api.getDisplaySettings();
        if (result?.ok && result.settings) syncDisplaySettingsControls(result.settings);
    } catch (_) {}
}

async function applyResolution(value) {
    if (!/^\d+x\d+$/.test(String(value || ''))) {
        await refreshDisplaySettingsControls();
        return;
    }

    const api = window.sagileExtensions;
    if (!api || typeof api.setResolution !== 'function') {
        showToast(displaySettingsMessage(
            'settings.general.displaySettingsUnavailable',
            'Esta configuração está disponível apenas no aplicativo.'
        ), 'error');
        return;
    }

    // A resolução define o tamanho da janela; saia do fullscreen para que ela seja visível.
    if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch (_) {}
    }
    const fullscreen = document.getElementById('fullscreen');
    if (fullscreen) fullscreen.checked = false;
    try { localStorage.setItem('fullscreenEnabled', 'false'); } catch (_) {}

    try {
        const result = await api.setResolution(value);
        if (!result?.ok) throw new Error(result?.error || 'Não foi possível alterar a resolução.');
        syncDisplaySettingsControls(result.settings || { resolution: value });
        showToast(displaySettingsMessage(
            'settings.general.resolutionChanged',
            'Resolução alterada para {{resolution}}',
            { resolution: value }
        ), 'success');
    } catch (err) {
        showToast(err.message || 'Não foi possível alterar a resolução.', 'error');
        await refreshDisplaySettingsControls();
    }
}

async function applyInterfaceScale(value) {
    const api = window.sagileExtensions;
    if (!api || typeof api.setScale !== 'function') {
        showToast(displaySettingsMessage(
            'settings.general.displaySettingsUnavailable',
            'Esta configuração está disponível apenas no aplicativo.'
        ), 'error');
        return;
    }

    try {
        const result = await api.setScale(value);
        if (!result?.ok) throw new Error(result?.error || 'Não foi possível alterar a escala.');
        const settings = result.settings || { scale: Number(value) };
        syncDisplaySettingsControls(settings);
        const percent = Math.round(Number(settings.scale) * 100);
        showToast(displaySettingsMessage(
            'settings.general.scaleChanged',
            'Escala da interface alterada para {{scale}}%',
            { scale: percent }
        ), 'success');
    } catch (err) {
        showToast(err.message || 'Não foi possível alterar a escala.', 'error');
        await refreshDisplaySettingsControls();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('resolutionSelect') && !document.getElementById('interfaceScaleSelect')) return;
    refreshDisplaySettingsControls();
    if (window.sagileExtensions?.onProfileChanged) {
        window.sagileExtensions.onProfileChanged(() => refreshDisplaySettingsControls());
    }
});

// ===================== GRAVAÇÃO DE VÍDEO =====================
let _mediaRecorder = null;
let _recordedChunks = [];
let _recordingInterval = null;
let _recordingSeconds = 0;

async function _startRecording() {
    if (_mediaRecorder) return;
    try {
        const { desktopCapturer } = window.require ? window.require('electron') : {};
        // Usa getUserMedia com chromeMediaSource para capturar a tela
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
                mandatory: {
                    chromeMediaSource: 'desktop',
                    minWidth: 1280, maxWidth: 1920,
                    minHeight: 720, maxHeight: 1080,
                }
            }
        });
        _recordedChunks = [];
        _mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
        _mediaRecorder.ondataavailable = e => { if (e.data.size > 0) _recordedChunks.push(e.data); };
        _mediaRecorder.onstop = async () => {
            stream.getTracks().forEach(t => t.stop());
            const blob = new Blob(_recordedChunks, { type: 'video/webm' });
            const arrayBuffer = await blob.arrayBuffer();
            const filename = `recording_${Date.now()}.webm`;
            if (window.sagileExtensions) {
                const r = await window.sagileExtensions.saveRecording({ buffer: Array.from(new Uint8Array(arrayBuffer)), filename }).catch(() => ({ ok: false }));
                if (r.ok) showToast(`Gravação salva: ${filename}`, 'success');
                else showToast('Erro ao salvar gravação', 'error');
            }
            _mediaRecorder = null;
            _recordedChunks = [];
            _updateRecordingUI(false);
        };
        _mediaRecorder.start(1000);
        _recordingSeconds = 0;
        _recordingInterval = setInterval(() => {
            _recordingSeconds++;
            const m = String(Math.floor(_recordingSeconds / 60)).padStart(2, '0');
            const s = String(_recordingSeconds % 60).padStart(2, '0');
            const timeStr = `${m}:${s}`;
            const el = document.getElementById('recordingTime');
            if (el) el.textContent = timeStr;
            const ot = document.getElementById('recOverlayTime');
            if (ot) ot.textContent = timeStr;
        }, 1000);
        _updateRecordingUI(true);
        showToast('Gravação iniciada (F2 para parar)', 'info');
    } catch (err) {
        showToast('Erro ao iniciar gravação: ' + err.message, 'error');
        _mediaRecorder = null;
    }
}

function _stopRecording() {
    if (!_mediaRecorder) return;
    clearInterval(_recordingInterval);
    _recordingInterval = null;
    _mediaRecorder.stop();
}

function _updateRecordingUI(recording) {
    const btn = document.getElementById('recordBtn');
    const status = document.getElementById('recordingStatus');
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (btn) {
        btn.innerHTML = recording
            ? `⏹ ${_t('settings.videoCapture.stopRecording')}`
            : `<i class="lucide lucide-circle" style="color:#ff006e;"></i> ${_t('settings.videoCapture.startRecording')}`;
        btn.classList.toggle('recording', recording);
    }
    if (status) status.style.display = recording ? 'block' : 'none';

    // Overlay global de gravação
    let overlay = document.getElementById('recordingOverlay');
    if (recording) {
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'recordingOverlay';
            overlay.style.cssText = 'position:fixed;top:16px;right:16px;z-index:99999;display:flex;align-items:center;gap:8px;background:rgba(10,14,39,0.88);border:1px solid rgba(255,0,110,0.6);border-radius:10px;padding:8px 14px;pointer-events:none;backdrop-filter:blur(8px);box-shadow:0 0 18px rgba(255,0,110,0.3);';
            overlay.innerHTML = '<span id="recDot" style="width:10px;height:10px;border-radius:50%;background:#ff006e;display:inline-block;animation:recPulse 1s ease-in-out infinite;"></span><span style="color:#fff;font-size:13px;font-weight:700;letter-spacing:1px;">REC</span><span id="recOverlayTime" style="color:rgba(255,255,255,0.7);font-size:12px;font-family:monospace;">00:00</span>';
            // Injeta keyframes se ainda não existir
            if (!document.getElementById('recPulseStyle')) {
                const s = document.createElement('style');
                s.id = 'recPulseStyle';
                s.textContent = '@keyframes recPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.3;transform:scale(0.7)}}';
                document.head.appendChild(s);
            }
            document.body.appendChild(overlay);
        }
        overlay.style.display = 'flex';
    } else if (overlay) {
        overlay.style.display = 'none';
    }
}

function toggleRecording() {
    if (_mediaRecorder && _mediaRecorder.state === 'recording') _stopRecording();
    else _startRecording();
}

document.addEventListener('keydown', e => {
    if (e.key === 'F2') {
        e.preventDefault();
        toggleRecording();
    }
});

async function _loadRecordingsGallery() {
    if (!window.sagileExtensions) return;
    const gallery = document.getElementById('recordingsGallery');
    const empty = document.getElementById('recordingsEmpty');
    if (!gallery) return;
    const r = await window.sagileExtensions.listRecordings().catch(() => ({ ok: false, items: [] }));
    const items = r.items || [];
    if (!items.length) {
        gallery.innerHTML = '';
        if (empty) empty.style.display = 'block';
        return;
    }
    if (empty) empty.style.display = 'none';
    gallery.innerHTML = '';
    for (const it of items) {
        const fr = await window.sagileExtensions.toFileUrl(it.path).catch(() => ({ ok: false }));
        const card = document.createElement('div');
        card.style.cssText = 'display:flex;flex-direction:column;gap:6px;background:rgba(10,14,39,0.6);border:1px solid rgba(0,212,255,0.2);border-radius:8px;padding:10px;';
        if (fr.ok) {
            const video = document.createElement('video');
            video.src = fr.url;
            video.controls = true;
            video.style.cssText = 'width:100%;border-radius:5px;max-height:140px;background:#000;';
            card.appendChild(video);
        }
        const label = document.createElement('p');
        label.style.cssText = 'color:var(--text-secondary);font-size:11px;text-align:center;word-break:break-all;';
        label.textContent = it.filename;
        card.appendChild(label);
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:6px;';
        const btnFolder = document.createElement('button');
        btnFolder.className = 'btn-save';
        btnFolder.style.cssText = 'flex:1;padding:6px;font-size:11px;';
        btnFolder.textContent = `📂 ${window.i18n ? window.i18n.t('settings.videoCapture.saveFolder') : 'Explorador'}`;
        btnFolder.onclick = () => window.sagileExtensions?.showItemInFolder(it.path);
        const btnDel = document.createElement('button');
        btnDel.className = 'btn-cancel';
        btnDel.style.cssText = 'flex:1;padding:6px;font-size:11px;';
        btnDel.textContent = `🗑 ${window.i18n ? window.i18n.t('settings.videoCapture.deleteRecording') : 'Excluir'}`;
        btnDel.onclick = async () => {
            if (!confirm(`${window.i18n ? window.i18n.t('screenshots.delete') : 'Excluir'} "${it.filename}"?`)) return;
            const dr = await window.sagileExtensions.deleteRecording(it.path).catch(() => ({ ok: false }));
            if (dr.ok) { card.remove(); showToast(window.i18n ? window.i18n.t('toast.recordingDeleted') : 'Gravação excluída', 'info'); if (!gallery.children.length && empty) empty.style.display = 'block'; }
            else showToast(window.i18n ? window.i18n.t('common.error') : 'Erro', 'error');
        };
        actions.appendChild(btnFolder);
        actions.appendChild(btnDel);
        card.appendChild(actions);
        gallery.appendChild(card);
    }
}

// ===================== CONFIGURAÇÕES - MODAIS =====================
function openGraficosModal() { openModal('graficosModal'); }
function closeGraficosModal() { closeModal('graficosModal'); }

function openControleModal() { openModal('controleModal'); }
function closeControleModal() { closeModal('controleModal'); }

function openAudioModal() { openModal('audioModal'); }
function closeAudioModal() { closeModal('audioModal'); }

function openPastaJogosModal() { openModal('pastaJogosModal'); }
function closePastaJogosModal() { closeModal('pastaJogosModal'); }

function openBibliotecaModal() { openModal('bibliotecaModal'); loadLibraryItems(); }
function closeBibliotecaModal() { closeModal('bibliotecaModal'); }

function openConquistasModal() { openModal('conquistasModal'); }
function closeConquistasModal() { closeModal('conquistasModal'); }

function openCartoesMemoriaModal() { openModal('cartoesMemoriaModal'); }
function closeCartoesMemoriaModal() { closeModal('cartoesMemoriaModal'); }

function openOnlineModal() { openModal('onlineModal'); }
function closeOnlineModal() { closeModal('onlineModal'); }

function openAtalhosModal() { openModal('atalhosModal'); }
function closeAtalhosModal() { closeModal('atalhosModal'); }

function switchConfigTab(modalId, tabName, event) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.querySelectorAll('.config-tab-btn').forEach(b => b.classList.remove('active'));
    modal.querySelectorAll('.config-tab-panel').forEach(p => p.classList.remove('active'));
    if (event?.target) event.target.classList.add('active');
    const panel = modal.querySelector(`[data-tab-panel="${tabName}"]`);
    if (panel) panel.classList.add('active');
}

function saveConfigModal(type) {
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    alert(_t('settings.configSaved').replace('{{type}}', type));
}

// ===================== JOGOS - MODAIS =====================
function openLojaModal() { openModal('lojaModal'); }
function closeLojaModal() { closeModal('lojaModal'); }

function openAtivarCodigoModal() { openModal('ativarCodigoModal'); }
function closeAtivarCodigoModal() { closeModal('ativarCodigoModal'); }

function openAdicionarJogoModal() { openModal('adicionarJogoModal'); }
function closeAdicionarJogoModal() { closeModal('adicionarJogoModal'); }

function openMetadadosModal() { openModal('metadadosModal'); }
function closeMetadadosModal() { closeModal('metadadosModal'); }

function ativarCodigo() {
    const code = document.getElementById('codigoJogo')?.value.trim();
    if (code) { 
        const _t = k => (window.i18n ? window.i18n.t(k) : k);
        alert(_t('settings.codeActivated').replace('{{code}}', code)); 
        closeAtivarCodigoModal(); 
    }
}

function salvarNovoJogo() {
    const titulo = document.getElementById('jogoTitulo')?.value.trim();
    if (!titulo) { 
        const _t = k => (window.i18n ? window.i18n.t(k) : k);
        alert(_t('game.enterTitle')); 
        return; 
    }
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    alert(_t('game.addedSuccess').replace('{{title}}', titulo));
    closeAdicionarJogoModal();
}


function openEditorConfigModal() { openModal('editorConfigModal'); }
function closeEditorConfigModal() { closeModal('editorConfigModal'); }

function openTesteControleModal() { openModal('testeControleModal'); }
function closeTesteControleModal() { closeModal('testeControleModal'); }

function openPatchesModal() { openModal('patchesModal'); }
function closePatchesModal() { closeModal('patchesModal'); }

function openTrapacasModal() { openModal('trapacasModal'); }
function closeTrapacasModal() { closeModal('trapacasModal'); }

function openHackingSpeedModal() { openModal('hackingSpeedModal'); }
function closeHackingSpeedModal() { closeModal('hackingSpeedModal'); }

function openAtualizacoesModal() { openModal('atualizacoesModal'); }
function closeAtualizacoesModal() { closeModal('atualizacoesModal'); }

function openExtenssoesModal() { openModal('extensoesModal'); extLoadEmulatorsList(); }
function closeExtenssoesModal() { closeModal('extensoesModal'); }

function openGravacaoModal() { openModal('gravacaoModal'); _loadRecordingsGallery(); }
function closeGravacaoModal() { closeModal('gravacaoModal'); }

function updateEmulatorSpeed(val) {
    const el = document.getElementById('speedValue');
    if (el) el.textContent = parseFloat(val).toFixed(1) + 'x';
}
function resetEmulatorSpeed() {
    const slider = document.getElementById('speedSlider');
    if (slider) { slider.value = 1; updateEmulatorSpeed(1); }
}

function saveConfigFile() { 
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    alert(_t('common.success')); 
    closeEditorConfigModal(); 
}
function applyPatch(btn) { btn.textContent = '✓ Aplicado'; btn.disabled = true; }
function applyCheat() { 
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    alert(_t('game.cheatApplied')); 
    closeTrapacasModal(); 
}
function downloadCoverFromLink() {
    const url = document.getElementById('coverLinkInput')?.value.trim();
    if (url) alert('Capa baixada: ' + url);
}
function downloadCapasOnline(btn) { btn.textContent = 'Baixando...'; setTimeout(() => { btn.textContent = '✓ Concluído'; }, 2000); }
function addManualPatch() { 
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    alert(_t('game.patchAdded')); 
}
function downloadMetadadosOnline() { 
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    alert(_t('game.metadataDownloaded')); 
}
function criarNovoCartao() { 
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    alert(_t('settings.memoryCardCreated')); 
}
function importarCartaoMemoria() { document.getElementById('importarCartaoInput')?.click(); }
function salvarPerfilControle() { alert('Perfil de controle salvo!'); }
function aplicarPerfilControle() { alert('Perfil de controle aplicado!'); }

function updateControlDeviceImage(value) {
    const img = document.getElementById('controlDeviceImg');
    if (!img) return;
    img.src = value === 'Teclado'
        ? 'https://i.ibb.co/zV2K9gLY/Teclado.png'
        : 'https://us.aimcontrollers.com/wp-content/uploads/2023/10/XBOX-DEFAULT_WHITE_FRONT_PANEL.png';
}

function selectControlPort(btn, portName) {
    document.querySelectorAll('.control-side-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const portaSelect = document.getElementById('portaControle');
    if (portaSelect) {
        const opt = Array.from(portaSelect.options).find(o => o.text === portName);
        if (opt) portaSelect.value = opt.value;
        else {
            const newOpt = new Option(portName, portName);
            portaSelect.appendChild(newOpt);
            portaSelect.value = portName;
        }
    }
    const isKeyboard = portName === 'Teclas de Atalho';
    const isDisconnected = portName === 'Não Conectado';
    const tipoSelect = document.getElementById('tipoControle');
    if (tipoSelect) tipoSelect.value = isKeyboard ? 'Teclado' : 'Joystick';
    const img = document.getElementById('controlDeviceImg');
    if (img) {
        img.src = isKeyboard
            ? 'https://i.ibb.co/zV2K9gLY/Teclado.png'
            : 'https://us.aimcontrollers.com/wp-content/uploads/2023/10/XBOX-DEFAULT_WHITE_FRONT_PANEL.png';
    }
    const controlCenter = document.querySelector('.control-center');
    if (controlCenter) controlCenter.style.opacity = isDisconnected ? '0.4' : '1';
}

// ===================== NOTIFICAÇÕES =====================
function openNotifications() { alert('Notificações em desenvolvimento...'); }

// ===================== SCREENSHOTS =====================
async function takeScreenshot() {
    if (!window.sagileExtensions) return;
    const r = await window.sagileExtensions.captureScreenshot().catch(() => ({ ok: false }));
    if (!r.ok) { showToast('Erro ao capturar screenshot', 'error'); return; }
    showToast('Screenshot salva: ' + r.filename, 'success');
    // Atualiza galeria se o modal estiver aberto
    const modal = document.getElementById('screenshotsModal');
    if (modal && modal.style.display === 'flex') _loadScreenshotsGallery();
}

async function _loadScreenshotsGallery() {
    if (!window.sagileExtensions) return;
    const gallery = document.getElementById('screenshotGallery');
    if (!gallery) return;
    const r = await window.sagileExtensions.listScreenshots().catch(() => ({ ok: false, items: [] }));
    const items = r.items || [];
    if (!items.length) {
        gallery.innerHTML = `<div class="gallery-empty"><i class="lucide lucide-camera" style="font-size:48px;color:var(--neon-blue);margin-bottom:10px;"></i><p>${window.i18n ? window.i18n.t('screenshots.empty') : 'Nenhuma screenshot ainda'}</p><p style="font-size:12px;color:var(--text-secondary);">${window.i18n ? window.i18n.t('screenshots.captureFirst') : 'Pressione F10 para capturar sua primeira imagem'}</p></div>`;
        return;
    }
    gallery.innerHTML = '';
    for (const it of items) {
        const fr = await window.sagileExtensions.toFileUrl(it.path).catch(() => ({ ok: false }));
        const item = document.createElement('div');
        item.className = 'screenshot-item';
        item.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
        if (fr.ok) {
            const img = document.createElement('img');
            img.src = fr.url;
            img.alt = it.filename;
            img.style.cssText = 'width:100%;border-radius:6px;border:1px solid rgba(0,212,255,0.2);cursor:pointer;';
            img.onclick = () => window.open(fr.url, '_blank');
            item.appendChild(img);
        }
        const label = document.createElement('p');
        label.style.cssText = 'color:var(--text-secondary);font-size:11px;text-align:center;word-break:break-all;';
        label.textContent = it.filename;
        item.appendChild(label);
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:6px;';
        const btnView = document.createElement('button');
        btnView.className = 'btn-save';
        btnView.style.cssText = 'flex:1;padding:6px;font-size:11px;';
        btnView.textContent = `🔍 ${window.i18n ? window.i18n.t('screenshots.viewImage') : 'Ver imagem'}`;
        btnView.onclick = () => fr.ok && window.open(fr.url, '_blank');
        const btnDel = document.createElement('button');
        btnDel.className = 'btn-cancel';
        btnDel.style.cssText = 'flex:1;padding:6px;font-size:11px;';
        btnDel.textContent = `🗑 ${window.i18n ? window.i18n.t('screenshots.delete') : 'Excluir'}`;
        btnDel.onclick = async () => {
            if (!confirm(`${window.i18n ? window.i18n.t('screenshots.delete') : 'Excluir'} "${it.filename}"?`)) return;
            const dr = await window.sagileExtensions.deleteScreenshot(it.path).catch(() => ({ ok: false }));
            if (dr.ok) { item.remove(); showToast(window.i18n ? window.i18n.t('toast.screenshotDeleted') : 'Screenshot excluída', 'info'); }
            else showToast(window.i18n ? window.i18n.t('common.error') : 'Erro', 'error');
        };
        actions.appendChild(btnView);
        actions.appendChild(btnDel);
        item.appendChild(actions);
        gallery.appendChild(item);
    }
}

function openScreenshotsModal() {
    openModal('screenshotsModal');
    _loadScreenshotsGallery();
}
function closeScreenshotsModal() { closeModal('screenshotsModal'); }

document.addEventListener('keydown', e => { if (e.key === 'F10') { e.preventDefault(); takeScreenshot(); } });

// ===================== FUNDO PERSONALIZADO =====================
function applyCustomBackground() {
    try {
        const savedBg = localStorage.getItem('customBackground');
        const bgOverlay = document.querySelector('[data-bg-overlay]');
        
        if (savedBg && bgOverlay) {
            bgOverlay.style.backgroundImage = `url('${savedBg}')`;
        }
    } catch (_) {}
}

function resetBackground() {
    localStorage.removeItem('customBackground');
    applyCustomBackground();
}

document.addEventListener('DOMContentLoaded', function () {
    const bgInput = document.getElementById('backgroundImageInput');
    if (bgInput) {
        bgInput.addEventListener('change', function () {
            const file = this.files[0];
            if (!file) return;
            
            const reader = new FileReader();
            reader.onload = function (e) {
                localStorage.setItem('customBackground', e.target.result);
                applyCustomBackground();
            };
            reader.readAsDataURL(file);
        });
    }
    
    applyCustomBackground();
});

// Aplicar fundo imediatamente (antes do DOM carregar para não ter flash)
applyCustomBackground();

// ===================== SAIR =====================
function exitApplication() {
    if (window.electronAPI) window.electronAPI.quit();
    else window.close();
}

// ===================== SAIR DA CONTA ONLINE =====================


async function signOutOnline() {
    if (!window.sagileExtensions) return;

    if (!confirm('Deseja sair da sua conta online?\n\nVocê precisará fazer login novamente na próxima vez.')) return;

    const encryptedSession = localStorage.getItem('eclipse7_supabase_session');
    let result = null;

    try {
        if (encryptedSession) {
            result = await window.sagileExtensions.authSignOut(encryptedSession);
        }
    } catch (err) {
        console.warn('[auth] Erro ao fazer logout:', err.message);
    }

    // Remove a sessão local independentemente da resposta do servidor.
    localStorage.removeItem('eclipse7_supabase_session');

    if (result && !result.ok) {
        console.warn('[auth] Logout remoto falhou:', result.error);
    }

    window.location.replace('profiles.html');
}



// ===================== CONQUISTAS =====================
function loadConquistasRetroAchievements() {
    const status = document.getElementById('conquistasRaStatus');
    const list = document.getElementById('conquistasRaList');
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (status) status.textContent = _t('common.loading');
    if (list) list.innerHTML = '';
    const user = localStorage.getItem('ra_username') || '';
    const key = localStorage.getItem('ra_apikey') || '';
    if (!user || !key) {
        if (status) status.textContent = _t('achievements.configureHint');
        return;
    }
    fetch(`https://retroachievements.org/API/API_GetUserRecentlyPlayedGames.php?z=${user}&y=${key}&c=10`)
        .then(r => r.json())
        .then(data => {
            if (status) status.textContent = _t('achievements.recentGames').replace('{{count}}', data.length);
            data.forEach(game => {
                const row = document.createElement('div');
                row.className = 'conquistas-ra-row';
                row.innerHTML = `<div class="conquistas-ra-title">${game.Title}</div><div class="conquistas-ra-meta">${game.NumAchieved || 0}/${game.NumPossibleAchievements} ${_t('achievements.title').toLowerCase()}</div>`;
                if (list) list.appendChild(row);
            });
        })
        .catch(() => { if (status) status.textContent = _t('achievements.error'); });
}

// ===================== SALVAR CONFIGURAÇÕES =====================
function saveSettings() {
    const user = document.getElementById('raUsernameInput')?.value.trim();
    const key = document.getElementById('raApiKeyInput')?.value.trim();
    if (user) localStorage.setItem('ra_username', user);
    if (key) localStorage.setItem('ra_apikey', key);
    const hint = document.getElementById('settingsSaveHint');
    if (hint) { hint.textContent = window.i18n ? window.i18n.t('settings.saved') : 'Salvo!'; hint.style.opacity = 1; setTimeout(() => hint.style.opacity = 0, 2000); }
}

// ===================== EXTENSÕES =====================
function extPickEmulatorExe() {
    if (window.sagileExtensions) {
        window.sagileExtensions.selectExecutable().then(r => {
            if (r.ok) {
                const el = document.getElementById('extEmuExe');
                if (el) el.value = r.path;
            }
        });
    } else {
        alert('Função disponível apenas no app Electron.');
    }
}

function extPickScanFolder() {
    if (window.sagileExtensions) {
        window.sagileExtensions.selectFolder().then(r => {
            if (r.ok) {
                const el = document.getElementById('extScanFolder');
                if (el) el.value = r.path;
            }
        });
    } else {
        alert('Função disponível apenas no app Electron.');
    }
}

function extRunScan() {
    const folderEl = document.getElementById('extScanFolder');
    const statusEl = document.getElementById('extScanStatus');
    const listEl = document.getElementById('extLibraryList');
    const folder = folderEl?.value.trim();
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (!folder) { alert(_t('tools.extensions.scanner.chooseFolder')); return; }
    if (!window.sagileExtensions) { alert('Função disponível apenas no app Electron.'); return; }
    if (statusEl) statusEl.textContent = _t('tools.extensions.scanner.searching');
    window.sagileExtensions.scanFolderShallow(folder).then(r => {
        if (!r.ok) { if (statusEl) statusEl.textContent = _t('common.error') + ': ' + r.error; return; }
        if (statusEl) statusEl.textContent = _t('tools.extensions.scanner.added').replace('{{count}}', r.added) +
            ` | Restaurados: ${r.restored || 0} | Total: ${r.items.length}`;
        if (listEl) {
            listEl.innerHTML = '';
            (r.discovered || r.items).slice(0, 60).forEach(it => {
                const li = document.createElement('li');
                li.style.cssText = 'padding:4px 0;border-bottom:1px solid rgba(0,212,255,0.1);';
                li.textContent = it.title || it.path.split(/[\\/]/).pop();
                listEl.appendChild(li);
            });
        }
        showAllHomeLibrary();
        updateCarousel();
    }).catch(err => { if (statusEl) statusEl.textContent = _t('common.error') + ': ' + err.message; });
}

function extAddEmulator() {
    const name = document.getElementById('extEmuName')?.value.trim();
    const exe  = document.getElementById('extEmuExe')?.value.trim();
    const exts = document.getElementById('extEmuExts')?.value.trim();
    if (!name) { alert('Informe o nome do emulador.'); return; }
    if (!exe)  { alert('Selecione o executável do emulador.'); return; }
    if (!window.sagileExtensions) { alert('Função disponível apenas no app Electron.'); return; }
    window.sagileExtensions.getEmulators().then(r => {
        const list = (r.ok && r.data?.emulators) ? [...r.data.emulators] : [];
        const extensions = exts ? exts.split(',').map(e => e.trim().replace(/^\./, '')).filter(Boolean) : [];
        list.push({ id: Date.now().toString(), name, executablePath: exe, supportedExtensions: extensions });
        return window.sagileExtensions.saveEmulators(list);
    }).then(result => {
        if (!result?.ok) throw new Error(result?.error || 'Falha ao salvar emuladores.');
        alert(`Emulador "${name}" adicionado!`);
        document.getElementById('extEmuName').value = '';
        document.getElementById('extEmuExe').value = '';
        document.getElementById('extEmuExts').value = '';
        extLoadEmulatorsList();
        renderHomeLibrary();
        updateCarousel();
    }).catch(err => alert('Erro: ' + err.message));
}

function extRemoveSelectedEmulator() {
    const ul = document.getElementById('extEmulatorsList');
    if (!ul) return;
    const selected = ul.querySelector('li.selected');
    if (!selected) { alert('Selecione um emulador na lista para remover.'); return; }
    const emuId = selected.dataset.emuId;
    if (!emuId || !window.sagileExtensions) return;
    if (!confirm(`Remover "${selected.dataset.emuName}" do programa? Os arquivos do emulador não serão deletados.`)) return;
    window.sagileExtensions.getEmulators().then(r => {
        if (!r.ok || !Array.isArray(r.data?.emulators)) throw new Error(r.error || 'Falha ao carregar emuladores.');
        const list = (r.ok && r.data?.emulators) ? r.data.emulators.filter(e => e.id !== emuId) : [];
        return window.sagileExtensions.saveEmulators(list);
    }).then(result => {
        if (!result?.ok) throw new Error(result?.error || 'Falha ao salvar emuladores.');
        extLoadEmulatorsList();
        renderHomeLibrary();
        updateCarousel();
    }).catch(err => alert('Erro: ' + err.message));
}

function extLoadEmulatorsList() {
    if (!window.sagileExtensions) return;
    const ul = document.getElementById('extEmulatorsList');
    if (!ul) return;
    window.sagileExtensions.getEmulators().then(r => {
        ul.innerHTML = '';
        const list = (r.ok && r.data?.emulators) ? r.data.emulators : [];
        if (!list.length) { ul.innerHTML = `<li style="color:var(--text-secondary)">${window.i18n ? window.i18n.t('tools.extensions.emulators.none') : 'Nenhum emulador cadastrado.'}</li>`; return; }
        list.forEach(em => {
            const li = document.createElement('li');
            li.dataset.emuId = em.id;
            li.dataset.emuName = em.name;
            li.style.cssText = 'padding:6px 8px;border-radius:4px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;';
            li.innerHTML = `<span>${em.name} <small style="color:var(--text-secondary)">${em.supportedExtensions?.join(', ') || ''}</small></span>`;
            li.onclick = () => {
                ul.querySelectorAll('li').forEach(l => { l.style.background = ''; l.classList.remove('selected'); });
                li.style.background = 'rgba(0,212,255,0.15)';
                li.classList.add('selected');
            };
            ul.appendChild(li);
        });
    });
}

// ===================== CAPAS AUTOMÁTICAS =====================
async function fetchGameCover(title) {
    try {
        const q = encodeURIComponent(title.replace(/\.[^.]+$/, ''));
        const r = await fetch(`https://api.rawg.io/api/games?key=&search=${q}&page_size=1`);
        if (!r.ok) return null;
        const d = await r.json();
        return d.results?.[0]?.background_image || null;
    } catch { return null; }
}

let libraryRenderVersion = 0;
let carouselRenderVersion = 0;
let homeLibraryFilter = 'todos';
let modalLibraryVersion = 0;

async function getLibraryViewRows() {
    const api = window.sagileExtensions;
    const optional = method => Promise.resolve().then(() => api[method]?.())
        .catch(error => { console.warn('Dados complementares indisponíveis:', method, error); return null; });
    const [lib, data, meta, stats] = await Promise.all([
        api.getLibrary(), optional('getGameData'), optional('getAllMetadata'), optional('getAllGameStats')
    ]);
    if (!lib.ok) throw new Error(lib.error || 'Falha ao carregar biblioteca.');
    return window.LibraryView.buildRows(lib.data.items, data?.ok ? data.data : {},
        meta?.ok ? meta.metadata : {}, item => window.GameData?.gameIdFromItem(item) || item.path,
        stats?.ok ? stats.data : {})
        .filter(i => !i.hidden && !i.isEmulator && (!i.isExtension || i.type === 'steam'));
}

function showAllHomeLibrary() {
    homeLibraryFilter = 'todos';
    for (const id of ['libFilterName', 'libFilterCat', 'libFilterPlat', 'libFilterStatus']) {
        const field = document.getElementById(id);
        if (field) field.value = '';
    }
    renderHomeLibrary();
}

function setHomeLibraryFilter(mode) {
    homeLibraryFilter = mode;
    renderHomeLibrary();
}

async function loadLibraryItems() {
    const grid = document.getElementById('bibliotecaGrid');
    if (!grid || !window.sagileExtensions) return;
    const version = ++modalLibraryVersion;
    try {
        const rows = await getLibraryViewRows();
        if (version !== modalLibraryVersion) return;
        grid.replaceChildren();
        if (!rows.length) {
            grid.textContent = 'Nenhum jogo na biblioteca.';
            return;
        }
        rows.forEach(item => {
            const card = document.createElement('div');
            card.className = 'library-modal-game';
            if (item.localCoverPath) {
                const cover = document.createElement('img');
                cover.alt = '';
                window.sagileExtensions.toFileUrl(item.localCoverPath).then(result => {
                    if (result.ok) cover.src = result.url;
                }).catch(() => {});
                card.appendChild(cover);
            }
            const name = document.createElement('span');
            name.textContent = item.displayName || item.path.split(/[\\/]/).pop();
            card.appendChild(name);
            const type = document.createElement('small');
            type.textContent = item.type === 'steam' ? 'Steam' : (item.extension || '').toUpperCase();
            card.appendChild(type);
            grid.appendChild(card);
        });
    } catch (error) {
        if (version === modalLibraryVersion) grid.textContent = error.message;
    }
}

function renderLibraryTiles(grid, items) {
    const fragment = document.createDocumentFragment();
    for (const item of items) {
        const title = item.displayName || item.title || item.path.split(/[\\/]/).pop() || 'Jogo';
        const tile = document.createElement('div');
        tile.className = 'home-app-library-tile';
        tile.title = title;
        tile.tabIndex = 0;
        tile.setAttribute('role', 'button');
        tile.dataset.gameId = window.GameData?.gameIdFromItem(item) || '';
        if (item.category) tile.dataset.category = item.category;
        if (item.platform) tile.dataset.platform = item.platform;

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'game-remove-btn';
        remove.title = 'Remover da biblioteca';
        remove.textContent = '✕';
        remove.addEventListener('click', event => {
            event.stopPropagation();
            event.preventDefault();
            removeGameFromLibrary(item.path);
        });

        const cover = document.createElement('div');
        cover.className = 'home-app-library-cover-wrap';
        const fallback = document.createElement('div');
        fallback.className = 'home-app-library-cover-fallback';
        fallback.style.display = 'flex';
        fallback.textContent = title[0].toUpperCase();
        cover.appendChild(fallback);
        const label = document.createElement('span');
        label.className = 'home-app-library-title-overlay';
        label.textContent = title;
        const type = document.createElement('span');
        type.className = 'home-app-library-type-pill';
        type.textContent = item.extension || '';
        tile.append(remove, cover, label, type);
        const launch = async () => {
            let emulators = [];
            try {
                const result = await window.sagileExtensions.getEmulators();
                if (result.ok) emulators = result.data?.emulators || [];
            } catch (_) {}
            const compatible = emulators.filter(em => Array.isArray(em.supportedExtensions) &&
                em.supportedExtensions.some(ext => (ext.startsWith('.') ? ext : '.' + ext).toLowerCase() === (item.extension || '').toLowerCase()));
            launchLibraryItem(item, compatible);
        };
        tile.addEventListener('click', launch);
        tile.addEventListener('keydown', event => {
            if (event.target === tile && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault();
                launch();
            }
        });
        fragment.appendChild(tile);

        const coverUrl = item.localCoverPath
            ? Promise.resolve().then(() => window.sagileExtensions.toFileUrl(item.localCoverPath)).then(r => r.ok ? r.url : null)
            : Promise.resolve().then(() => fetchGameCover(title));
        coverUrl.then(url => {
            if (!url) return;
            const image = document.createElement('img');
            image.className = 'home-app-library-cover';
            image.alt = title;
            image.onload = () => { fallback.style.display = 'none'; };
            image.onerror = () => image.remove();
            image.src = url;
            cover.appendChild(image);
        }).catch(() => {});
    }
    grid.replaceChildren(fragment);
}

function renderLibraryFallback(grid, items) {
    grid.textContent = '';
    for (const item of items) {
        const tile = document.createElement('button');
        const title = item.displayName || item.path.split(/[\\/]/).pop() || 'Jogo';
        tile.type = 'button';
        tile.className = 'home-app-library-tile';
        tile.title = title;
        tile.textContent = title;
        tile.style.minHeight = '100px';
        tile.addEventListener('click', async () => {
            let emulators = [];
            try {
                const result = await window.sagileExtensions.getEmulators();
                if (result.ok) emulators = result.data?.emulators || [];
            } catch (_) {}
            const compatible = emulators.filter(em => Array.isArray(em.supportedExtensions) &&
                em.supportedExtensions.some(ext => (ext.startsWith('.') ? ext : '.' + ext).toLowerCase() === (item.extension || '').toLowerCase()));
            launchLibraryItem(item, compatible);
        });
        grid.appendChild(tile);
    }
}

function renderHomeLibrary() {
    if (!window.sagileExtensions) return;
    const version = ++libraryRenderVersion;
    document.querySelectorAll('[data-library-filter]').forEach(button => {
        button.classList.toggle('active', button.dataset.libraryFilter === homeLibraryFilter);
        button.setAttribute('aria-pressed', String(button.dataset.libraryFilter === homeLibraryFilter));
    });
    getLibraryViewRows().then(rows => {
        if (version !== libraryRenderVersion) return;
        const grid = document.getElementById('homeAppLibraryGrid');
        const empty = document.getElementById('homeAppLibraryEmpty');
        if (!grid) return;
        const items = window.LibraryView.filterRows(rows, homeLibraryFilter);
        grid.hidden = false;
        grid.style.display = 'grid';
        if (empty) empty.hidden = items.length > 0;
        if (items.length) {
            try {
                renderLibraryTiles(grid, items);
            } catch (error) {
                console.error('Erro ao montar cartões da biblioteca:', error);
                renderLibraryFallback(grid, items);
            }
            const hasFilters = ['libFilterName', 'libFilterCat', 'libFilterPlat', 'libFilterStatus']
                .some(id => document.getElementById(id)?.value);
            if (hasFilters) applyLibFilter();
        } else {
            grid.textContent = '';
        }
        const boxes = document.querySelectorAll('.progress-box-value');
        if (boxes.length >= 4) {
            const top = window.LibraryView.filterRows(rows, 'maisjogados')[0];
            const seconds = rows.reduce((sum, row) => sum + row.playtime, 0);
            boxes[0].textContent = top ? (top.displayName || top.path.split(/[\\/]/).pop()) : '—';
            boxes[1].textContent = rows.length;
            boxes[2].textContent = typeof window.GameData?.formatPlaytime === 'function'
                ? window.GameData.formatPlaytime(Math.floor(seconds))
                : '—';
            boxes[3].textContent = rows.filter(row => row.multiplayer).length;
        }
    }).catch(error => {
        console.error('Erro ao carregar biblioteca:', error);
        if (version !== libraryRenderVersion) return;
        const empty = document.getElementById('homeAppLibraryEmpty');
        if (empty) {
            empty.hidden = false;
            empty.textContent = 'Não foi possível exibir a biblioteca. ' + error.message;
        }
    });
}

async function openQuickGamePicker(kind) {
    if (!window.sagileExtensions?.pickGameFile) {
        alert('Erro ao abrir: a integração do programa não está disponível. Recarregue o Eclipse-7.');
        return;
    }
    try {
        const result = await window.sagileExtensions.pickGameFile(kind);
        if (!result?.ok || !result.path) return;
        const filePath = result.path;
        const name = filePath.replaceAll('\\', '/').split('/').pop();
        const extension = name.includes('.') ? `.${name.split('.').pop().toLowerCase()}` : '';
        const type = extension === '.steam' ? 'steam' : extension === '.exe' && kind !== 'iso' ? 'exe' : 'rom';
        const item = { path: filePath, type, extension, displayName: name };
        let compatibles = [];
        if (type === 'rom') {
            const emuResult = await window.sagileExtensions.getEmulators?.();
            const emulators = emuResult?.ok ? emuResult.data?.emulators || [] : [];
            compatibles = emulators.filter(em => Array.isArray(em.supportedExtensions) &&
                em.supportedExtensions.some(ext => (ext.startsWith('.') ? ext : '.' + ext).toLowerCase() === extension));
        }
        launchLibraryItem(item, compatibles);
    } catch (error) {
        alert('Erro ao abrir: ' + error.message);
    }
}

function launchLibraryItem(item, compatibles) {
  if (!window.sagileExtensions || typeof window.sagileExtensions.launchItem !== 'function') {
    alert('Erro ao abrir: a integração do programa não está disponível. Recarregue o Eclipse-7.');
    return;
  }

  const ext = (item.extension || '').toLowerCase();

  // 🔒 INTERCEPTAÇÃO ABSOLUTA NO HANDLER PRINCIPAL DE CLIQUE
  if (ext === ".steam" || item.type === "steam") {
    const gameId = window.GameData?.gameIdFromItem(item) || item.gameId || '';
    window.sagileExtensions.launchItem({
      path: item.path,
      type: 'steam',
      gameId,
      displayName: item.displayName,
      title: item.title,
      extension: item.extension,
      steamAppId: item.steamAppId
    })
      .then(result => { if (!result.ok) alert('Erro ao abrir: ' + result.error); })
      .catch(error => alert('Erro ao abrir: ' + error.message));
    return;
  }

  const gameId = window.GameData ? window.GameData.gameIdFromItem(item) : (item.gameId || '');

    const doLaunch = (payload) => {
        const displayName = item.displayName || item.title || item.path.split(/[\\/]/).pop();
        window.sagileExtensions.launchItem({ ...payload, gameId, displayName })
            .then(r => {
                if (!r?.ok) {
                    alert('Erro ao abrir: ' + (r?.error || 'Falha ao abrir o jogo.'));
                    return;
                }
                if (typeof showGameLaunchNotif === 'function') {
                    showGameLaunchNotif(item);
                }
            })
            .catch(err => alert('Erro ao abrir: ' + err.message));
    };

    // .exe roda direto
    if (item.type === 'exe' || (item.extension || '').toLowerCase() === '.exe') {
        doLaunch({ path: item.path, type: 'exe' });
        return;
    }

    // Nenhum emulador compatível
    if (!compatibles.length) {
        alert('Nenhum emulador cadastrado para este tipo de arquivo ("' + (item.extension || '') + '").\nCadastre um emulador em Ferramentas → Extensões.');
        return;
    }

    // Um único emulador — abre direto
    if (compatibles.length === 1) {
        doLaunch({ path: item.path, type: item.type || 'rom', emulatorId: compatibles[0].id });
        return;
    }

    // Múltiplos emuladores — pergunta qual usar
    const title = item.displayName || item.title || item.path.split(/[\\/]/).pop();
    const options = compatibles.map((em, i) => `${i + 1}. ${em.name}`).join('\n');
    const choice = prompt(`Qual emulador usar para "${title}"?\n\n${options}\n\nDigite o número:`);
    const idx = parseInt(choice) - 1;
    if (isNaN(idx) || idx < 0 || idx >= compatibles.length) return;
    doLaunch({ path: item.path, type: item.type || 'rom', emulatorId: compatibles[idx].id });
}

// ===================== JOGOS - ADICIONAR =====================
function selecionarCapaArquivo() {
    if (window.sagileExtensions) {
        window.sagileExtensions.pickImageFile().then(r => {
            if (!r.ok) return;
            const preview = document.getElementById('capaPreview');
            if (preview) preview.innerHTML = `<img src="" style="max-height:150px;max-width:100%;object-fit:contain;" id="capaPreviewImg">`;
            window.sagileExtensions.toFileUrl(r.path).then(fr => {
                if (fr.ok) {
                    const img = document.getElementById('capaPreviewImg');
                    if (img) img.src = fr.url;
                    document.getElementById('capaPreview').dataset.path = r.path;
                }
            });
        });
    } else {
        document.getElementById('capaFileInput')?.click();
    }
}

function selecionarCapaOnline() {
    const url = prompt('Cole o link da capa:');
    if (url) {
        const preview = document.getElementById('capaPreview');
        if (preview) { preview.innerHTML = `<img src="${url}" style="max-height:150px;max-width:100%;object-fit:contain;">`; preview.dataset.url = url; }
    }
}

function selecionarPastaJogo() {
    if (window.sagileExtensions) {
        window.sagileExtensions.selectFolder().then(r => {
            if (r.ok) { const el = document.getElementById('jogoPasta'); if (el) el.value = r.path; }
        });
    }
}

function selecionarExecutavel() {
    if (window.sagileExtensions) {
        window.sagileExtensions.selectExecutable().then(r => {
            if (r.ok) {
                const el = document.getElementById('caminhoExecucao');
                if (el) el.value = r.path;
            }
        });
    } else {
        document.getElementById('execFileInput')?.click();
    }
}

function salvarNovoJogo() {
    const titulo = document.getElementById('jogoTitulo')?.value.trim();
    if (!titulo) { alert('Informe o título do jogo.'); return; }
    const execPath = document.getElementById('caminhoExecucao')?.value.trim();
    if (!execPath) { alert('Selecione o executável ou URL do jogo.'); return; }
    if (!window.sagileExtensions) { alert('Função disponível apenas no app Electron.'); return; }

    const extMatch = execPath.match(/\.([^.\\/]+)$/);
    const ext = extMatch ? '.' + extMatch[1].toLowerCase() : '.exe';
    const capaPreview = document.getElementById('capaPreview');
    const capaPath = capaPreview?.dataset.path || null;
    const capaUrl  = capaPreview?.dataset.url  || null;

    // Se tem URL de capa (vinda dos metadados), baixa localmente antes de salvar
    const resolveCapaPath = async () => {
        if (capaPath) return capaPath; // arquivo local já selecionado
        if (capaUrl && window.sagileExtensions?.downloadCoverFromUrl) {
            const r = await window.sagileExtensions.downloadCoverFromUrl({
                url: capaUrl,
                itemPath: execPath,
            }).catch(() => ({ ok: false }));
            if (r.ok) return r.localCoverPath;
        }
        return null;
    };

    const finalize = (localCoverPath) => {
        const newItem = {
            path: execPath,
            type: 'exe',
            extension: ext,
            displayName: titulo,
            title: titulo,
            ...(localCoverPath ? { localCoverPath } : {})
        };

        window.sagileExtensions.getLibrary().then(libR => {
            const existing = (libR.ok && libR.data?.items) ? libR.data.items : [];
            // Remove entrada antiga com mesmo path se existir, depois insere a nova
            const filtered = existing.filter(i => i.path.toLowerCase() !== execPath.toLowerCase());
            filtered.push(newItem);

            // Salva via patchLibraryItem se já existia, senão usa scanFolderShallow para registrar
            // e depois patch para aplicar título e capa
            const alreadyExists = existing.some(i => i.path.toLowerCase() === execPath.toLowerCase());

            if (alreadyExists) {
                return window.sagileExtensions.patchLibraryItem({
                    itemPath: execPath,
                    patch: { displayName: titulo, title: titulo, hidden: false, ...(localCoverPath ? { localCoverPath } : {}) }
                });
            } else {
                // Registra o item diretamente escaneando só a pasta raiz
                const dir = execPath.replace(/[\\/][^\\/]+$/, '');
                return window.sagileExtensions.scanFolderShallow(dir).then(() =>
                    window.sagileExtensions.patchLibraryItem({
                        itemPath: execPath,
                        patch: { displayName: titulo, title: titulo, hidden: false, ...(localCoverPath ? { localCoverPath } : {}) }
                    })
                );
            }
        }).then(() => {
            renderHomeLibrary();
            updateCarousel();
            closeAdicionarJogoModal();
            ['jogoTitulo','jogoClassificacao','jogoPlataforma','jogoGenero','jogoDesenvolvedor',
             'jogoPublicadora','jogoSerie','jogoEstado','jogoAvaliacao','jogoCategoria',
             'jogoSinopse','jogoPasta','caminhoExecucao'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });
            if (capaPreview) {
                capaPreview.innerHTML = 'Imagem de capa';
                delete capaPreview.dataset.path;
                delete capaPreview.dataset.url;
            }
        }).catch(err => alert('Erro ao salvar: ' + err.message));
    };

    resolveCapaPath().then(resolvedPath => {
        if (resolvedPath && !capaUrl) {
            // arquivo local — usa applyCustomCover para copiar
            window.sagileExtensions.applyCustomCover({ itemPath: execPath, sourcePath: resolvedPath })
                .then(r => finalize(r.ok ? r.localCoverPath : null))
                .catch(() => finalize(null));
        } else {
            // URL já foi baixada por resolveCapaPath, ou sem capa
            finalize(resolvedPath);
        }
    }).catch(() => finalize(null));
}

function extPickExeFolder() {
    if (!window.sagileExtensions) { alert('Disponível apenas no app Electron.'); return; }
    window.sagileExtensions.selectFolder().then(r => {
        if (r.ok) { const el = document.getElementById('extExeScanFolder'); if (el) el.value = r.path; }
    });
}

function extPickSingleExe() {
    if (!window.sagileExtensions) {
        alert('Função disponível apenas no app Electron.');
        return;
    }
    
    window.sagileExtensions.selectExecutable().then(r => {
        if (r.ok && r.path) {
            document.getElementById('extSingleExePath').value = r.path;
            document.getElementById('extSingleExeStatus').textContent = '';
        }
    }).catch(err => {
        document.getElementById('extSingleExeStatus').textContent = '❌ Erro ao selecionar arquivo: ' + err.message;
        document.getElementById('extSingleExeStatus').style.color = '#ff006e';
    });
}

async function extAddSingleExeToLibrary() {
    const exePath = document.getElementById('extSingleExePath')?.value.trim();
    const statusEl = document.getElementById('extSingleExeStatus');
    
    if (!exePath) {
        statusEl.textContent = '❌ Selecione um arquivo .exe primeiro.';
        statusEl.style.color = '#ff006e';
        return;
    }
    
    if (!window.sagileExtensions) {
        alert('Função disponível apenas no app Electron.');
        return;
    }
    
    try {
        statusEl.textContent = '⏳ Adicionando à biblioteca...';
        statusEl.style.color = 'var(--neon-blue)';
        
        // 1. Verificar se já existe na biblioteca
        const libR = await window.sagileExtensions.getLibrary();
        const existing = (libR.ok && libR.data?.items) ? libR.data.items : [];
        const alreadyExists = existing.some(i => i.path.toLowerCase() === exePath.toLowerCase());
        
        if (alreadyExists) {
            statusEl.textContent = 'ℹ️ Este programa já está na biblioteca.';
            statusEl.style.color = 'var(--neon-blue)';
            return;
        }
        
        // 2. Adicionar o item diretamente
        const fileName = exePath.split(/[\\/]/).pop();
        const displayName = fileName.replace('.exe', '').replace(/_/g, ' ').replace(/-/g, ' ');
        
        const newItem = {
            path: exePath,
            type: 'exe',
            extension: '.exe',
            displayName: displayName,
            title: displayName,
            hidden: false
        };
        
        await window.sagileExtensions.patchLibraryItem({ itemPath: exePath, patch: newItem });
        
        // 3. Atualizar interface
        renderHomeLibrary();
        updateCarousel();
        
        // Limpar campo
        document.getElementById('extSingleExePath').value = '';
        
        statusEl.textContent = `✅ "${displayName}" adicionado à biblioteca com sucesso!`;
        statusEl.style.color = '#00ff88';
        
        showToast(`"${displayName}" adicionado à biblioteca`, 'success');
        
    } catch (err) {
        statusEl.textContent = '❌ Erro ao adicionar: ' + err.message;
        statusEl.style.color = '#ff006e';
    }
}

function extScanExeFolder() {
    const folder = document.getElementById('extExeScanFolder')?.value.trim();
    const statusEl = document.getElementById('extExeScanStatus');
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (!folder) { alert(_t('tools.extensions.scanner.chooseFolder')); return; }
    if (!window.sagileExtensions) { alert('Disponível apenas no app Electron.'); return; }
    if (statusEl) statusEl.textContent = _t('tools.extensions.scanner.searching');

    window.sagileExtensions.getLibrary().then(libR => {
        const existingPaths = new Set(
            ((libR.ok && libR.data?.items) ? libR.data.items : [])
                .map(i => i.path.toLowerCase())
        );
        return window.sagileExtensions.findExecutables(folder).then(r => ({ r, existingPaths }));
    }).then(({ r, existingPaths }) => {
        if (!r.ok) { if (statusEl) statusEl.textContent = _t('common.error') + ': ' + r.error; return; }
        const exes = r.items.filter(i => (i.extension || '').toLowerCase() === '.exe');
        if (!exes.length) { if (statusEl) statusEl.textContent = _t('tools.extensions.empty'); return; }
        if (statusEl) statusEl.textContent = `${exes.length} ${_t('tools.extensions.scanner.programs').toLowerCase()}.`;
        _openExeSelectionModal(exes, existingPaths);
    }).catch(err => { if (statusEl) statusEl.textContent = _t('common.error') + ': ' + err.message; });
}

function _openExeSelectionModal(exes, existingPaths) {
    let modal = document.getElementById('exeSelectionModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'exeSelectionModal';
        modal.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.7);align-items:center;justify-content:center;backdrop-filter:blur(6px);';
        modal.innerHTML = `
            <div style="background:linear-gradient(135deg,rgba(10,14,39,0.98),rgba(26,31,58,0.97));border:1px solid rgba(0,212,255,0.3);border-radius:16px;padding:24px;width:480px;max-width:95vw;max-height:80vh;display:flex;flex-direction:column;gap:16px;box-shadow:0 20px 60px rgba(0,0,0,0.7);">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <h3 style="color:var(--neon-blue);font-size:16px;font-weight:700;letter-spacing:1px;margin:0;">&#128194; PROGRAMAS DETECTADOS</h3>
                    <button onclick="document.getElementById('exeSelectionModal').style.display='none'" style="background:none;border:none;color:var(--text-secondary);font-size:20px;cursor:pointer;line-height:1;">&#10005;</button>
                </div>
                <p style="color:var(--text-secondary);font-size:13px;margin:0;">Selecione quais programas deseja adicionar à biblioteca:</p>
                <div style="display:flex;gap:8px;">
                    <button onclick="_exeSelAll(true)" style="flex:1;padding:6px;background:rgba(0,212,255,0.1);border:1px solid rgba(0,212,255,0.3);border-radius:6px;color:var(--neon-blue);font-size:12px;cursor:pointer;">&#10004; Selecionar todos</button>
                    <button onclick="_exeSelAll(false)" style="flex:1;padding:6px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.15);border-radius:6px;color:var(--text-secondary);font-size:12px;cursor:pointer;">&#10005; Desmarcar todos</button>
                </div>
                <div id="exeSelectionList" style="overflow-y:auto;max-height:320px;display:flex;flex-direction:column;gap:6px;"></div>
                <div style="display:flex;gap:10px;margin-top:4px;">
                    <button onclick="_confirmExeSelection()" style="flex:1;padding:12px;background:linear-gradient(135deg,var(--neon-blue),var(--neon-purple));border:none;border-radius:10px;color:#fff;font-size:14px;font-weight:700;cursor:pointer;">&#10004; Adicionar selecionados</button>
                    <button onclick="document.getElementById('exeSelectionModal').style.display='none'" style="padding:12px 16px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);border-radius:10px;color:var(--text-secondary);font-size:13px;cursor:pointer;">Cancelar</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    const listEl = document.getElementById('exeSelectionList');
    listEl.innerHTML = '';
    modal._exes = exes;

    exes.forEach((it, idx) => {
        const name = it.path.split(/[\\/]/).pop();
        const alreadyIn = existingPaths.has(it.path.toLowerCase());
        const row = document.createElement('label');
        row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(26,31,58,0.7);border:1px solid rgba(0,212,255,0.15);border-radius:8px;cursor:pointer;';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.dataset.idx = idx;
        cb.checked = !alreadyIn;
        cb.style.cssText = 'width:16px;height:16px;accent-color:var(--neon-blue);flex-shrink:0;cursor:pointer;';
        const info = document.createElement('div');
        info.style.cssText = 'flex:1;min-width:0;';
        info.innerHTML = `<div style="font-size:13px;font-weight:600;color:${alreadyIn ? 'var(--text-secondary)' : 'var(--text-primary)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${name}</div>${alreadyIn ? '<div style="font-size:11px;color:rgba(0,212,255,0.5);margin-top:2px;">J\u00e1 na biblioteca</div>' : ''}`;
        row.appendChild(cb);
        row.appendChild(info);
        listEl.appendChild(row);
    });

    modal.style.display = 'flex';
}

function _exeSelAll(checked) {
    document.querySelectorAll('#exeSelectionList input[type=checkbox]').forEach(cb => cb.checked = checked);
}

async function _confirmExeSelection() {
    const modal = document.getElementById('exeSelectionModal');
    if (!modal || !modal._exes) return;
    const checkboxes = document.querySelectorAll('#exeSelectionList input[type=checkbox]');
    const selected = modal._exes.filter((_, idx) => checkboxes[idx]?.checked);
    modal.style.display = 'none';
    if (!selected.length) { showToast('Nenhum programa selecionado.', 'info'); return; }

    try {
        for (const it of selected) {
            const result = await window.sagileExtensions.patchLibraryItem({
                itemPath: it.path, patch: { hidden: false, type: 'exe', extension: '.exe' }
            });
            if (!result.ok) throw new Error(result.error || 'Falha ao adicionar jogo.');
        }
    } catch (error) {
        renderHomeLibrary();
        updateCarousel();
        showToast('Erro ao adicionar: ' + error.message, 'error');
        return;
    }

    renderHomeLibrary();
    updateCarousel();
    showToast(`${selected.length} programa(s) adicionado(s) \u00e0 biblioteca`, 'success');
    const statusEl = document.getElementById('extExeScanStatus');
    if (statusEl) statusEl.textContent = `${selected.length} programa(s) adicionado(s) \u00e0 biblioteca.`;
}

// ===================== CAROUSEL "O QUE HÁ DE NOVO" =====================
function clearCarouselGames() {
    if (!confirm('Remover os jogos do carousel "O que há de novo"? Os arquivos não serão apagados.')) return;
    document.querySelectorAll('.cover-tile-dynamic').forEach(el => el.remove());
}

// ✅ BOTÃO 1: LIMPAR BIBLIOTECA ESCANEADA (inclui registros da Steam)
function clearScannedLibrary() {
    if (!confirm('Limpar a biblioteca escaneada?\n\n✅ Remove jogos ROMs, .exe e da Steam\n✅ OS REGISTROS DA STEAM TAMBÉM SERÃO REMOVIDOS\n\nOs arquivos e a instalação dos jogos na Steam não serão apagados.')) return;
    if (!window.sagileExtensions || !window.sagileExtensions.clearScannedLibrary) return;

    window.sagileExtensions.clearScannedLibrary().then(r => {
        if (r.ok) {
            renderHomeLibrary();
            updateCarousel();
            showToast(`✅ ${r.removed} registro(s) removidos da biblioteca.`, 'success');
        } else {
            showToast('Erro ao limpar biblioteca: ' + r.error, 'error');
        }
    }).catch(err => {
        showToast('Erro ao limpar biblioteca: ' + err.message, 'error');
    });
}

// ✅ BOTÃO 2: REMOVER TODOS OS JOGOS ADICIONADOS (TUDO)
function removeAllAddedGames() {
    if (!confirm('Remover TODOS os jogos adicionados?\n\n✅ Remove ABSOLUTAMENTE TUDO\n✅ Incluindo jogos da Steam\n\nVocê poderá importar novamente depois.')) return;
    if (!window.sagileExtensions || !window.sagileExtensions.removeAllGames) return;

    window.sagileExtensions.removeAllGames().then(r => {
        if (r.ok) {
            renderHomeLibrary();
            updateCarousel();
            showToast(`✅ Biblioteca limpa! ${r.removed} jogos removidos.`, 'success');
        } else {
            showToast('Erro ao remover jogos: ' + r.error, 'error');
        }
    }).catch(err => {
        showToast('Erro ao remover jogos: ' + err.message, 'error');
    });
}

function removeGameFromLibrary(gamePath) {
    
    if (!confirm('Remover este jogo da biblioteca? Os arquivos não serão apagados do computador.')) return;
    if (!window.sagileExtensions || !window.sagileExtensions.removeGameDirectly) return;

    // 🔴 ✅ USA SCRIPT NATIVO QUE EDITA O ARQUIVO JSON DIRETAMENTE
    window.sagileExtensions.removeGameDirectly(gamePath).then(r => {
        if (r.ok) {
            renderHomeLibrary();
            updateCarousel();
            showToast('✅ Jogo REMOVIDO DEFINITIVAMENTE do arquivo JSON', 'success');
        } else {
            showToast('Erro: ' + r.error, 'error');
        }
    }).catch(err => {
        showToast('Erro ao remover jogo: ' + err.message, 'error');
    });
}

// ===== MENU DE CONTEXTO DO CAROUSEL =====
let _carouselCtxItem = null;

function openCarouselCtxMenu(e, item) {
    e.preventDefault();
    _carouselCtxItem = item;
    const menu = document.getElementById('carouselCtxMenu');
    if (!menu) return;
    menu.style.display = 'block';
    const x = Math.min(e.clientX, window.innerWidth - 220);
    const y = Math.min(e.clientY, window.innerHeight - 140);
    menu.style.left = x + 'px';
    menu.style.top  = y + 'px';
}

document.addEventListener('click', e => {
    const menu = document.getElementById('carouselCtxMenu');
    if (menu && !e.target.closest('#carouselCtxMenu')) menu.style.display = 'none';
});

function carouselCtxAction(type) {
    const menu = document.getElementById('carouselCtxMenu');
    if (menu) menu.style.display = 'none';
    const item = _carouselCtxItem;
    if (!item) return;

    if (type === 'name') {
        const current = item.displayName || item.title || item.path.split(/[\\/]/).pop();
        const val = prompt('Novo nome para o jogo:', current);
        if (!val || !val.trim()) return;
        window.sagileExtensions?.patchLibraryItem({ itemPath: item.path, patch: { displayName: val.trim(), title: val.trim() } })
            .then(() => { item.title = val.trim(); item.displayName = val.trim(); updateCarousel(); renderHomeLibrary(); })
            .catch(err => alert('Erro: ' + err.message));
        return;
    }

    if (type === 'exe') {
        window.sagileExtensions?.selectExecutable().then(r => {
            if (!r.ok) return;
            window.sagileExtensions.patchLibraryItem({ itemPath: item.path, patch: { path: r.path } })
                .then(() => { item.path = r.path; updateCarousel(); renderHomeLibrary(); })
                .catch(err => alert('Erro: ' + err.message));
        });
        return;
    }

    if (type === 'cover') {
        window.sagileExtensions?.pickImageFile().then(async r => {
            if (!r.ok) return;
            const res = await window.sagileExtensions.applyCustomCover({ itemPath: item.path, sourcePath: r.path });
            if (!res.ok) { alert('Erro: ' + res.error); return; }
            item.localCoverPath = res.localCoverPath;
            updateCarousel();
            renderHomeLibrary();
        });
    }
}

function updateCarousel() {
    if (!window.sagileExtensions) return;
    const version = ++carouselRenderVersion;
    const carousel = document.getElementById('sistemaCoverCarousel');
    if (!carousel) return;

    Promise.all([
        window.sagileExtensions.getLibrary(),
        window.sagileExtensions.getEmulators()
    ]).then(([libR, emuR]) => {
        if (version !== carouselRenderVersion) return;
        const items = (libR.ok && libR.data?.items) ? libR.data.items.filter(i => !i.hidden) : [];
        const emulators = (emuR.ok && emuR.data?.emulators) ? emuR.data.emulators : [];

        // Remove tiles dinâmicos anteriores (mantém o tile da PS Store e o tile +)
        carousel.querySelectorAll('.cover-tile-dynamic').forEach(el => el.remove());

        // Insere antes do tile +
        const addTile = carousel.querySelector('[data-action="add-game"]');

        // Exibe primeiro os jogos adicionados mais recentemente.
        items.slice(-8).reverse().forEach(it => {
            const title = it.displayName || it.title || it.path.split(/[\\/]/).pop();
            const ext = (it.extension || '').toLowerCase();
            const compatibles = emulators.filter(em =>
                Array.isArray(em.supportedExtensions) &&
                em.supportedExtensions.some(e => (e.startsWith('.') ? e : '.' + e) === ext)
            );

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cover-tile cover-tile-dynamic';
            btn.title = title;
            btn.innerHTML = `<div class="cover-tile-fallback">${title[0].toUpperCase()}</div>`;
            const fallback = btn.firstElementChild;
            btn.onclick = () => launchLibraryItem(it, compatibles);
            btn.addEventListener('contextmenu', e => openCarouselCtxMenu(e, it));

            // Capa
            if (it.localCoverPath && window.sagileExtensions) {
                window.sagileExtensions.toFileUrl(it.localCoverPath).then(fr => {
                    if (!fr.ok) return;
                    const img = document.createElement('img');
                    img.src = fr.url; img.alt = title;
                    img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;';
                    img.onload = () => fallback.remove();
                    img.onerror = () => img.remove();
                    btn.appendChild(img);
                });
            } else {
                fetchGameCover(title).then(url => {
                    if (!url) return;
                    const img = document.createElement('img');
                    img.src = url; img.alt = title;
                    img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;';
                    img.onerror = () => img.remove();
                    img.onload = () => fallback.remove();
                    btn.appendChild(img);
                });
            }

            if (addTile) carousel.insertBefore(btn, addTile);
            else carousel.appendChild(btn);
        });
    });
}

// ===================== BIOS =====================
function openBiosModal() {
    openModal('biosModal');
    // Restaura caminhos salvos
    ['biosEuaPath', 'biosEuPath', 'biosJapPath'].forEach(id => {
        const saved = localStorage.getItem(id);
        const el = document.getElementById(id);
        if (el && saved) el.value = saved;
    });
}
function closeBiosModal() { closeModal('biosModal'); }

function setBiosPath(inputId, fileInput) {
    const file = fileInput.files[0];
    if (!file) return;
    const el = document.getElementById(inputId);
    if (el) el.value = file.name;
}

function saveBios() {
    ['biosEuaPath', 'biosEuPath', 'biosJapPath'].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.value) localStorage.setItem(id, el.value);
    });
    closeBiosModal();
}

// ===================== CONTROLLER HUD (só confirmar + voltar) =====================
function buildHud() {
    const hud = document.getElementById('controllerHud');
    if (!hud) return;
    const style = localStorage.getItem('controllerStyle') || 'playstation';
    const isXbox = style === 'xbox';
    // confirmar: PS=✕(idx 0), Xbox=A(idx 0)
    // voltar:    PS=○(idx 1), Xbox=B(idx 1)
    const btns = isXbox
        ? [ { label: 'A', idx: 0, color: '#6dc86d', hint: window.i18n ? window.i18n.t('common.confirm') : 'Confirmar' },
            { label: 'B', idx: 1, color: '#e05555', hint: window.i18n ? window.i18n.t('nav.back') : 'Voltar'    } ]
        : [ { label: '✕', idx: 0, color: '#6aa0e6', hint: window.i18n ? window.i18n.t('common.confirm') : 'Confirmar' },
            { label: '○', idx: 1, color: '#dc3c3c', hint: window.i18n ? window.i18n.t('nav.back') : 'Voltar'    } ];
    hud.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'controller-hud-row';
    btns.forEach(d => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px;';
        const b = document.createElement('span');
        b.className = 'hud-btn';
        b.textContent = d.label;
        b.dataset.idx = d.idx;
        b.style.borderColor = d.color;
        b.style.color = d.color;
        const hint = document.createElement('span');
        hint.style.cssText = `font-size:10px;color:rgba(255,255,255,0.5);letter-spacing:0.5px;`;
        hint.textContent = d.hint;
        wrap.appendChild(b);
        wrap.appendChild(hint);
        row.appendChild(wrap);
    });
    hud.appendChild(row);
}

function updateHud(gamepad) {
    const hud = document.getElementById('controllerHud');
    if (!hud || !gamepad) return;
    const style = localStorage.getItem('controllerStyle') || 'playstation';
    const isXbox = style === 'xbox';
    hud.querySelectorAll('.hud-btn').forEach(b => {
        const idx = parseInt(b.dataset.idx);
        const pressed = gamepad.buttons[idx]?.pressed;
        b.classList.toggle('active', !!pressed);
        if (pressed) {
            b.style.boxShadow = `0 0 12px ${isXbox ? (idx===0?'#6dc86d':'#e05555') : (idx===0?'#6aa0e6':'#dc3c3c')}`;
        } else {
            b.style.boxShadow = '';
        }
    });
}

// ===================== GAMEPAD LOOP (todas as páginas para HUD, físico só no fullscreen) =====================
let _gpRaf = null;
function _gpLoop() {
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(gamepads).find(g => g);
    if (gp) updateHud(gp);

    // Teste de controle (index.html)
    if (gp) updateCtrlTest(gp);

    _gpRaf = requestAnimationFrame(_gpLoop);
}

document.addEventListener('DOMContentLoaded', () => {
    buildHud();
    window.addEventListener('gamepadconnected', e => {
        const status = document.getElementById('ctrlTestStatus');
        if (status) status.textContent = `${window.i18n ? window.i18n.t('settings.controller.controllerConnected') : 'Controle conectado'}: ${e.gamepad.id}`;
        if (!_gpRaf) _gpLoop();
    });
    window.addEventListener('gamepaddisconnected', () => {
        const status = document.getElementById('ctrlTestStatus');
        if (status) status.textContent = window.i18n ? window.i18n.t('settings.controller.noController') : 'Nenhum controle detectado';
    });
    // Inicia loop se já houver controle conectado
    const existing = navigator.getGamepads ? Array.from(navigator.getGamepads()).find(g => g) : null;
    if (existing && !_gpRaf) _gpLoop();
});

// ===================== TESTE DE CONTROLE (index.html) =====================
// Mapeamento: índice do botão Gamepad API → id do indicador
const CTRL_MAP = {
    0: 'ci-a', 1: 'ci-b', 2: 'ci-x', 3: 'ci-y',
    4: 'ci-lb', 5: 'ci-rb', 6: 'ci-lt', 7: 'ci-rt',
    8: 'ci-back', 9: 'ci-start',
    10: 'ci-ls', 11: 'ci-rs',
    12: 'ci-du', 13: 'ci-dd', 14: 'ci-dl', 15: 'ci-dr',
};

function updateCtrlTest(gp) {
    Object.entries(CTRL_MAP).forEach(([idx, elId]) => {
        const el = document.getElementById(elId);
        if (!el) return;
        const pressed = gp.buttons[idx] && gp.buttons[idx].pressed;
        el.classList.toggle('lit', !!pressed);
    });
}

// ===================== TOAST NOTIFICATIONS =====================
function showToast(msg, type = 'info', duration = 3500) {
    let container = document.getElementById('sagile-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'sagile-toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `sagile-toast toast-${type}`;
    const icons = { success: '✅', error: '❌', info: '🔔', achievement: '🏆' };
    toast.innerHTML = `<span class="sagile-toast-icon">${icons[type] || '🔔'}</span><span class="sagile-toast-text">${msg}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'toastOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// ===================== CAIXA DE NOTIFICAÇÕES (SINO) =====================
function openNotifBox() {
    openModal('notifBoxModal');
    if (window.sagileExtensions) {
        window.sagileExtensions.getAppVersion().then(r => {
            const el = document.getElementById('notifBoxVersion');
            if (el) el.textContent = r.ok ? `v${r.version}` : 'desconhecida';
        }).catch(() => {});
    }
}

// ===================== FILTRO PANEL TOGGLE =====================
function toggleFilterPanel(panelId, btn) {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    const isOpen = panel.classList.toggle('open');
    if (btn) btn.classList.toggle('active', isOpen);
    if (isOpen) {
        setTimeout(() => {
            document.addEventListener('click', function closePanel(e) {
                if (!panel.contains(e.target) && e.target !== btn && !btn?.contains(e.target)) {
                    panel.classList.remove('open');
                    if (btn) btn.classList.remove('active');
                    document.removeEventListener('click', closePanel);
                }
            });
        }, 10);
    }
}

// ===================== FILTRO CAROUSEL =====================
function applyCarouselFilter() {
    const name = (document.getElementById('carouselFilterName')?.value || '').toLowerCase();
    const cat  = document.getElementById('carouselFilterCat')?.value || '';
    const plat = document.getElementById('carouselFilterPlat')?.value || '';
    const carousel = document.getElementById('sistemaCoverCarousel');
    if (!carousel) return;
    carousel.querySelectorAll('.cover-tile-dynamic').forEach(tile => {
        const title = (tile.title || '').toLowerCase();
        const tileCat  = tile.dataset.category || '';
        const tilePlat = tile.dataset.platform || '';
        let show = true;
        if (name && !title.includes(name)) show = false;
        if (cat && tileCat && tileCat !== cat) show = false;
        if (plat && tilePlat && tilePlat !== plat) show = false;
        tile.style.display = show ? '' : 'none';
    });
}

// ===================== FILTRO BIBLIOTECA (index) =====================
let _libAllItems = [];
let _libGameDataCache = {};

async function _ensureLibGameData() {
  if (!window.sagileExtensions) return;
  const r = await window.sagileExtensions.getGameData().catch(() => ({ ok: false, data: {} }));
  _libGameDataCache = (r.ok && r.data) ? r.data : {};
}

async function applyLibFilter() {
  const name   = (document.getElementById('libFilterName')?.value || '').toLowerCase();
  const cat    = document.getElementById('libFilterCat')?.value || '';
  const plat   = document.getElementById('libFilterPlat')?.value || '';
  const status = document.getElementById('libFilterStatus')?.value || '';
  const grid   = document.getElementById('homeAppLibraryGrid');
  if (!grid) return;

  if (status) await _ensureLibGameData();

  grid.querySelectorAll('.home-app-library-tile').forEach(tile => {
    const title    = (tile.title || '').toLowerCase();
    const tileCat  = tile.dataset.category || '';
    const tilePlat = tile.dataset.platform || '';
    const gameId   = tile.dataset.gameId || '';
    let show = true;
    if (name   && !title.includes(name)) show = false;
    if (cat    && tileCat && tileCat !== cat) show = false;
    if (plat   && tilePlat && tilePlat !== plat) show = false;
    if (status && gameId) {
      const entry = _libGameDataCache[gameId] || {};
      const gs = entry.status || 'nao-iniciado';
      if (gs !== status) show = false;
    }
    tile.style.display = show ? '' : 'none';
  });
}


async function cycleGameStatus(btn, gameId) {
    if (!window.GameData) return;
    const current = await window.GameData.getStatus(gameId);
    const order = ['nao-iniciado', 'jogando', 'completo'];
    const next = order[(order.indexOf(current) + 1) % order.length];
    await window.GameData.setStatus(gameId, next);
    if (next === 'completo') await window.GameData.unlockAchievement(gameId, 'completed');
    btn.textContent = window.GameData.STATUS_LABELS[next];
    btn.className = `progress-game-status ${next === 'jogando' ? 'status-jogando' : next === 'completo' ? 'status-completo' : ''}`;
}

async function confirmResetGameData() {
    if (!confirm('Resetar TODOS os dados de tempo, conquistas e progresso? Esta ação não pode ser desfeita.')) return;
    if (!window.GameData) return;
    await window.GameData.resetAllGameData();
    renderProgressSection();
    showToast('Dados resetados', 'info');
}

// ===================== PLUGINS =====================
const PLUGINS_KEY = 'sagile_plugins';

function getPlugins() {
    try { return JSON.parse(localStorage.getItem(PLUGINS_KEY)) || []; } catch (_) { return []; }
}
function savePlugins(list) {
    try { localStorage.setItem(PLUGINS_KEY, JSON.stringify(list)); } catch (_) {}
}

function openPluginsModal() {
    openModal('pluginsModal');
    renderPluginsList();
    // Mostra botão + só se isDev
    if (window.sagileExtensions) {
        window.sagileExtensions.isDevMode().then(r => {
            const btn = document.getElementById('pluginsDevBtn');
            if (btn) btn.style.display = r.isDev ? 'block' : 'none';
        }).catch(() => {});
    }
}
function closePluginsModal() { closeModal('pluginsModal'); }

function renderPluginsList() {
    const list = document.getElementById('pluginsList');
    if (!list) return;
    const plugins = getPlugins();
    if (!plugins.length) {
        list.innerHTML = `<div class="plugins-empty">${window.i18n ? window.i18n.t('tools.plugins.empty') : 'vazio'}</div>`;
        return;
    }
    list.innerHTML = plugins.map((p, i) => `
        <div class="plugin-item">
            <span class="plugin-item-name">🧩 ${p.name}</span>
            <button class="plugin-item-remove" onclick="removePlugin(${i})" title="Remover">✕</button>
        </div>
    `).join('');
}

function removePlugin(idx) {
    const plugins = getPlugins();
    plugins.splice(idx, 1);
    savePlugins(plugins);
    renderPluginsList();
}

async function importPlugin() {
    if (!window.sagileExtensions) return;
    const r = await window.sagileExtensions.pickPlugin();
    if (!r.ok) return;
    const name = r.path.split(/[\\/]/).pop();
    const plugins = getPlugins();
    plugins.push({ name, path: r.path });
    savePlugins(plugins);
    renderPluginsList();
    showToast(`Plugin "${name}" importado`, 'success');
}

// ===================== NOTIFICAÇÕES AO ADICIONAR/REMOVER JOGOS =====================
// Sobrescreve clearCarouselGames para mostrar toast
const _origClearCarousel = window.clearCarouselGames;
window.clearCarouselGames = function() {
    if (!confirm('Remover os jogos do carousel "O que há de novo"? Os arquivos não serão apagados.')) return;
    document.querySelectorAll('.cover-tile-dynamic').forEach(el => el.remove());
    showToast('Jogos removidos', 'info');
};

// Sobrescreve salvarNovoJogo para mostrar toast
window.salvarNovoJogo = async function() {
    const titulo = document.getElementById('jogoTitulo')?.value.trim();
    if (!titulo) { alert('Informe o título do jogo.'); return; }
    const execPath = document.getElementById('caminhoExecucao')?.value.trim();
    if (!execPath) { alert('Selecione o executável ou URL do jogo.'); return; }
    if (!window.sagileExtensions) { alert('Função disponível apenas no app Electron.'); return; }

    const extMatch = execPath.match(/\.([^.\\/]+)$/);
    const ext = extMatch ? '.' + extMatch[1].toLowerCase() : '.exe';
    const capaPreview = document.getElementById('capaPreview');
    const capaPath = capaPreview?.dataset.path || null;
    const capaUrl  = capaPreview?.dataset.url  || null;

    try {
        // 1. Garante que o item existe na biblioteca antes de qualquer coisa
        const libR = await window.sagileExtensions.getLibrary();
        const existing = (libR.ok && libR.data?.items) ? libR.data.items : [];
        const alreadyExists = existing.some(i => i.path.toLowerCase() === execPath.toLowerCase());

        if (!alreadyExists) {
            // Insere o item diretamente sem depender do scan de pasta
            const newItem = { path: execPath, type: 'exe', extension: ext, displayName: titulo, title: titulo };
            await window.sagileExtensions.patchLibraryItem({ itemPath: execPath, patch: newItem }).catch(() => {});
            // Se patchLibraryItem falhou (item ainda não existe), força via scanFolderShallow
            const libR2 = await window.sagileExtensions.getLibrary();
            const stillMissing = !(libR2.ok && libR2.data?.items?.some(i => i.path.toLowerCase() === execPath.toLowerCase()));
            if (stillMissing) {
                const dir = execPath.replace(/[\\/][^\\/]+$/, '');
                await window.sagileExtensions.scanFolderShallow(dir);
            }
        }

        // 2. Resolve a capa: arquivo local ou URL de metadados
        let localCoverPath = null;
        try {
            if (capaPath && window.sagileExtensions.applyCustomCover) {
                const r = await window.sagileExtensions.applyCustomCover({ itemPath: execPath, sourcePath: capaPath });
                if (r.ok) localCoverPath = r.localCoverPath;
            } else if (capaUrl && window.sagileExtensions.downloadCoverFromUrl) {
                const r = await window.sagileExtensions.downloadCoverFromUrl({ url: capaUrl, itemPath: execPath });
                if (r.ok) localCoverPath = r.localCoverPath;
            }
        } catch (_) {}

        // 3. Aplica o patch com título e capa
        const patch = {
            displayName: titulo,
            title: titulo,
            hidden: false,
            ...(localCoverPath ? { localCoverPath } : {}),
        };
        await window.sagileExtensions.patchLibraryItem({ itemPath: execPath, patch });

        renderHomeLibrary();
        updateCarousel();
        closeAdicionarJogoModal();
        showToast(`"${titulo}" adicionado`, 'success');

        ['jogoTitulo','jogoClassificacao','jogoPlataforma','jogoGenero','jogoDesenvolvedor',
         'jogoPublicadora','jogoSerie','jogoEstado','jogoAvaliacao','jogoCategoria',
         'jogoSinopse','jogoPasta','caminhoExecucao'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        if (capaPreview) {
            capaPreview.innerHTML = 'Imagem de capa';
            delete capaPreview.dataset.path;
            delete capaPreview.dataset.url;
        }
        if (typeof renderProgressSection === 'function') renderProgressSection();

    } catch (err) {
        alert('Erro ao salvar: ' + err.message);
    }
};

// ===================== SOM DE BOTÃO =====================
(function () {
    var _btnAudio = null;
    function playBtnSound() {
        if (!_btnAudio) {
            _btnAudio = new Audio('button2.mp3');
            _btnAudio.volume = 0.5;
        }
        _btnAudio.currentTime = 0;
        _btnAudio.play().catch(function () {});
    }
    document.addEventListener('click', function (e) {
        var t = e.target;
        if (
            t.tagName === 'BUTTON' ||
            t.tagName === 'A' ||
            t.closest('button') ||
            t.closest('a') ||
            t.classList.contains('dropdown-item') ||
            t.classList.contains('nav-btn') ||
            t.classList.contains('modal-close') ||
            t.classList.contains('cover-tile') ||
            t.classList.contains('home-app-library-tile')
        ) {
            playBtnSound();
        }
    }, true);
})();


// ===================== BUSCA DE METADADOS =====================
let _metadataResults = [];
let _metadataSelected = null;

function closeMetadataPreview() {
    closeModal('metadataPreviewModal');
    _metadataResults = [];
    _metadataSelected = null;
}

function _showMetadataState(state) {
    ['metadataLoading', 'metadataResultsList', 'metadataPreview', 'metadataNotFound'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = id === state ? 'block' : 'none';
    });
}

async function buscarMetadados() {
    if (!window.sagileExtensions) { alert('Disponível apenas no app Electron.'); return; }

    const titulo = document.getElementById('jogoTitulo')?.value.trim();
    const execPath = document.getElementById('caminhoExecucao')?.value.trim();
    const rawName = titulo || (execPath ? execPath.split(/[\\\/]/).pop() : '');

    if (!rawName) { alert('Digite o título do jogo ou selecione um executável primeiro.'); return; }

    openModal('metadataPreviewModal');
    _showMetadataState('metadataLoading');
    const loadingText = document.getElementById('metadataLoadingText');
    if (loadingText) loadingText.textContent = `Buscando "${rawName}"...`;

    try {
        const r = await window.sagileExtensions.searchMetadata(rawName);
        if (!r.ok || !r.results?.length) { _showMetadataState('metadataNotFound'); return; }
        _metadataResults = r.results;
        if (r.results.length === 1) {
            await _loadMetadataPreview(r.results[0]);
        } else {
            _renderMetadataResultsList(r.results, r.normalized);
        }
    } catch (err) {
        _showMetadataState('metadataNotFound');
        console.error('[metadata]', err);
    }
}

function _renderMetadataResultsList(results, normalized) {
    _showMetadataState('metadataResultsList');
    const hint = document.querySelector('#metadataResultsList p');
    if (hint) hint.textContent = `${results.length} jogos encontrados para "${normalized}". Escolha o correto:`;
    const grid = document.getElementById('metadataResultsGrid');
    if (!grid) return;
    grid.innerHTML = '';
    results.forEach(item => {
        const row = document.createElement('button');
        row.type = 'button';
        row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(10,14,39,0.7);border:1px solid rgba(0,212,255,0.2);border-radius:8px;cursor:pointer;text-align:left;width:100%;transition:border-color 0.2s;color:var(--text-primary);';
        row.onmouseover = () => row.style.borderColor = 'rgba(0,212,255,0.6)';
        row.onmouseout  = () => row.style.borderColor = 'rgba(0,212,255,0.2)';
        const coverHtml = item.cover
            ? `<img src="${item.cover}" alt="" style="width:40px;height:56px;object-fit:cover;border-radius:4px;flex-shrink:0;">`
            : `<div style="width:40px;height:56px;background:rgba(0,212,255,0.1);border-radius:4px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:18px;">🎮</div>`;
        const sourceBadge = item.source === 'rawg'
            ? `<span style="font-size:10px;padding:2px 6px;background:rgba(0,212,255,0.15);border-radius:4px;color:var(--neon-blue);">RAWG</span>`
            : `<span style="font-size:10px;padding:2px 6px;background:rgba(139,0,255,0.15);border-radius:4px;color:var(--neon-purple);">TGDB</span>`;
        row.innerHTML = `${coverHtml}<div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${item.title}</div><div style="font-size:11px;color:var(--text-secondary);margin-top:3px;">${item.genre || ''}${item.releaseDate ? ' • ' + item.releaseDate : ''}</div><div style="margin-top:4px;">${sourceBadge}</div></div><span style="font-size:18px;color:rgba(0,212,255,0.5);">›</span>`;
        row.onclick = () => _loadMetadataPreview(item);
        grid.appendChild(row);
    });
}

async function _loadMetadataPreview(item) {
    _showMetadataState('metadataLoading');
    const loadingText = document.getElementById('metadataLoadingText');
    if (loadingText) loadingText.textContent = `Carregando detalhes de "${item.title}"...`;
    try {
        let detailed = item;
        if (window.sagileExtensions) {
            const r = await window.sagileExtensions.fetchMetadataDetails(item);
            if (r.ok && r.data) detailed = r.data;
        }
        _metadataSelected = detailed;
        _renderMetadataPreview(detailed);
    } catch (_) {
        _metadataSelected = item;
        _renderMetadataPreview(item);
    }
}

function _renderMetadataPreview(item) {
    _showMetadataState('metadataPreview');
    const cover   = document.getElementById('metaPreviewCover');
    const title   = document.getElementById('metaPreviewTitle');
    const genre   = document.getElementById('metaPreviewGenre');
    const release = document.getElementById('metaPreviewRelease');
    const desc    = document.getElementById('metaPreviewDesc');
    if (cover) { cover.src = item.cover || ''; cover.style.display = item.cover ? 'block' : 'none'; }
    if (title)   title.value   = item.title || '';
    if (genre)   genre.value   = item.genre || '';
    if (release) release.value = item.releaseDate || '';
    if (desc)    desc.value    = item.description || '';
}

async function aplicarMetadados() {
    if (!_metadataSelected) return;
    const title   = document.getElementById('metaPreviewTitle')?.value.trim();
    const genre   = document.getElementById('metaPreviewGenre')?.value.trim();
    const release = document.getElementById('metaPreviewRelease')?.value.trim();
    const desc    = document.getElementById('metaPreviewDesc')?.value.trim();
    const cover   = _metadataSelected.cover;

    if (title) { const el = document.getElementById('jogoTitulo'); if (el) el.value = title; }

    if (genre) {
        const genreEl = document.getElementById('jogoGenero');
        if (genreEl) {
            const genreLower = genre.toLowerCase();
            const map = { 'action': 'acao', 'adventure': 'aventura', 'fighting': 'luta', 'sports': 'esporte', 'rpg': 'rpg', 'ação': 'acao', 'aventura': 'aventura', 'luta': 'luta', 'esporte': 'esporte' };
            const mapped = Object.entries(map).find(([k]) => genreLower.includes(k));
            if (mapped) genreEl.value = mapped[1];
        }
    }

    if (release) {
        const releaseEl = document.getElementById('jogoDataLancamento');
        if (releaseEl) {
            const dateMatch = release.match(/(\d{4})/);
            if (dateMatch) releaseEl.value = release.includes('-') ? release.substring(0, 10) : dateMatch[1] + '-01-01';
        }
    }

    if (desc) { const el = document.getElementById('jogoSinopse'); if (el) el.value = desc; }

    if (cover) {
        const preview = document.getElementById('capaPreview');
        if (preview) {
            preview.innerHTML = `<img src="${cover}" style="max-height:150px;max-width:100%;object-fit:contain;">`;
            preview.dataset.url = cover;
            delete preview.dataset.path;
        }
    }

    closeMetadataPreview();
    if (typeof showToast === 'function') showToast('Metadados aplicados!', 'success');
}

// ===================== GERENCIAR METADADOS EM LOTE =====================
let _metaBatchUnsubscribe = null;
let _metaBatchRunning = false;

function openMetadadosModal() {
    openModal('metadadosModal');
    const wrap = document.getElementById('metaBatchProgressWrap');
    const result = document.getElementById('metaBatchResult');
    const log = document.getElementById('metaBatchLog');
    const bar = document.getElementById('metaBatchBar');
    const btn = document.getElementById('metaBatchBtn');
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (wrap) wrap.style.display = 'none';
    if (result) result.style.display = 'none';
    if (log) log.innerHTML = '';
    if (bar) bar.style.width = '0%';
    if (btn) { btn.disabled = false; btn.textContent = `⬇ ${_t('modals.metadados.downloadButton')}`; }
}

function closeMetadadosModal() {
    closeModal('metadadosModal');
    if (_metaBatchUnsubscribe) { _metaBatchUnsubscribe(); _metaBatchUnsubscribe = null; }
}

function _metaLog(msg, color = 'var(--text-secondary)') {
    const log = document.getElementById('metaBatchLog');
    if (!log) return;
    const line = document.createElement('div');
    line.style.color = color;
    line.style.padding = '1px 0';
    line.textContent = msg;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
}

async function startBatchMetadata() {
    if (_metaBatchRunning) return;
    if (!window.sagileExtensions) { alert('Disponível apenas no app Electron.'); return; }

    const keysStatus = await window.sagileExtensions.getMetadataKeysStatus().catch(() => ({ ok: false }));
    if (!keysStatus.ok || !keysStatus.igdbClientId) {
        alert('Configure as credenciais do IGDB em Configurações → API Keys antes de usar esta função.');
        return;
    }

    const onlyMissing = document.querySelector('input[name="metaMode"]:checked')?.value !== 'all';
    _metaBatchRunning = true;

    const btn     = document.getElementById('metaBatchBtn');
    const progWrap = document.getElementById('metaBatchProgressWrap');
    const label   = document.getElementById('metaBatchLabel');
    const count   = document.getElementById('metaBatchCount');
    const bar     = document.getElementById('metaBatchBar');
    const current = document.getElementById('metaBatchCurrent');
    const resultEl = document.getElementById('metaBatchResult');
    const log     = document.getElementById('metaBatchLog');

    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (btn) { btn.disabled = true; btn.textContent = _t('modals.metadados.searching'); }
    if (progWrap) progWrap.style.display = 'block';
    if (resultEl) resultEl.style.display = 'none';
    if (log) log.innerHTML = '';
    if (bar) bar.style.width = '0%';

    if (_metaBatchUnsubscribe) _metaBatchUnsubscribe();
    _metaBatchUnsubscribe = window.sagileExtensions.onMetadataBatchProgress(({ current: cur, total, title, status }) => {
        const _t = k => (window.i18n ? window.i18n.t(k) : k);
        if (count)   count.textContent   = `${cur}/${total}`;
        if (label)   label.textContent   = `${_t('modals.metadados.searching')} (${cur}/${total})`;
        if (bar)     bar.style.width     = total > 0 ? `${Math.round((cur / total) * 100)}%` : '0%';
        if (current) current.textContent = title || '';
        if (status === 'ok')        _metaLog(`✅ ${title}`, '#00ff88');
        else if (status === 'failed')  _metaLog(`❌ Não encontrado: ${title}`, 'rgba(255,100,100,0.8)');
        else if (status === 'searching') _metaLog(`🔍 ${title}`, 'rgba(0,212,255,0.5)');
    });

    try {
        const r = await window.sagileExtensions.batchDownloadMetadata({ onlyMissing });
        const _t = k => (window.i18n ? window.i18n.t(k) : k);
        if (_metaBatchUnsubscribe) { _metaBatchUnsubscribe(); _metaBatchUnsubscribe = null; }
        if (bar)   bar.style.width = '100%';
        if (label) label.textContent = _t('common.success') || 'Concluído!';
        if (current) current.textContent = '';
        if (resultEl) {
            resultEl.style.display = 'block';
            if (r.ok) {
                resultEl.style.cssText = 'display:block;background:rgba(0,255,136,0.08);border:1px solid rgba(0,255,136,0.3);color:#00ff88;margin-top:12px;padding:12px;border-radius:8px;font-size:13px;';
                resultEl.innerHTML = `✅ Concluído — <strong>${r.found}</strong> jogo(s) com metadados, <strong>${r.skipped}</strong> ignorado(s), <strong>${r.failed}</strong> não encontrado(s).`;
            } else {
                resultEl.style.cssText = 'display:block;background:rgba(255,0,110,0.08);border:1px solid rgba(255,0,110,0.3);color:#ff6e9c;margin-top:12px;padding:12px;border-radius:8px;font-size:13px;';
                resultEl.textContent = '❌ Erro: ' + (r.error || 'Falha desconhecida.');
            }
        }
        if (r.ok && r.found > 0) { renderHomeLibrary(); updateCarousel(); showToast(`${r.found} jogo(s) com metadados baixados`, 'success'); }
    } catch (err) {
        if (resultEl) {
            resultEl.style.cssText = 'display:block;background:rgba(255,0,110,0.08);border:1px solid rgba(255,0,110,0.3);color:#ff6e9c;margin-top:12px;padding:12px;border-radius:8px;font-size:13px;';
            resultEl.textContent = '❌ Erro: ' + err.message;
        }
    } finally {
        _metaBatchRunning = false;
        const _t = k => (window.i18n ? window.i18n.t(k) : k);
        if (btn) { btn.disabled = false; btn.textContent = `⬇ ${_t('modals.metadados.downloadButton')}`; }
    }
}

// ===================== API KEYS =====================
let _apikeyCurrentApi = null;

const API_KEY_CONFIG = {
    rawg: { title: 'RAWG API Key', desc: 'Chave gratuita em rawg.io/apidocs', field1Label: 'API Key', field2: false },
    tgdb: { title: 'TheGamesDB API Key', desc: 'Chave gratuita em thegamesdb.net', field1Label: 'API Key', field2: false },
    igdb: { title: 'IGDB (Twitch) — Client ID e Client Secret', desc: 'Credenciais gratuitas em dev.twitch.tv/console', field1Label: 'Client ID', field2: true, field2Label: 'Client Secret' },
    steamgriddb: { title: 'SteamGridDB API Key', desc: 'Chave gratuita em steamgriddb.com/profile/preferences', field1Label: 'API Key', field2: false },
};

function openApiKeyInput(api) {
    _apikeyCurrentApi = api;
    const cfg = API_KEY_CONFIG[api];
    if (!cfg) return;
    document.getElementById('apikeyInputTitle').textContent = cfg.title;
    document.getElementById('apikeyInputDesc').textContent = cfg.desc;
    const f1 = document.getElementById('apikeyInputField');
    const f2 = document.getElementById('apikeyInputField2');
    f1.value = ''; f1.placeholder = cfg.field1Label;
    f2.value = ''; f2.style.display = cfg.field2 ? 'block' : 'none';
    if (cfg.field2) f2.placeholder = cfg.field2Label;
    document.getElementById('apikeyInputStatus').textContent = '';
    document.getElementById('apikeyInputModal').style.display = 'flex';
    setTimeout(() => f1.focus(), 50);
}

function closeApiKeyInput() {
    document.getElementById('apikeyInputModal').style.display = 'none';
    document.getElementById('apikeyInputField').value = '';
    document.getElementById('apikeyInputField2').value = '';
    _apikeyCurrentApi = null;
}

async function testAndSaveApiKey() {
    const api = _apikeyCurrentApi;
    if (!api || !window.sagileExtensions) return;
    const val1 = document.getElementById('apikeyInputField').value.trim();
    const val2 = document.getElementById('apikeyInputField2').value.trim();
    const statusEl = document.getElementById('apikeyInputStatus');
    const btn = document.getElementById('apikeyInputTestBtn');
    if (!val1) { statusEl.textContent = '⚠️ Cole a chave no campo acima.'; statusEl.style.color = '#ffa500'; return; }
    if (api === 'igdb' && !val2) { statusEl.textContent = '⚠️ Preencha também o Client Secret.'; statusEl.style.color = '#ffa500'; return; }
    btn.disabled = true;
    statusEl.textContent = 'Testando...'; statusEl.style.color = 'var(--text-secondary)';
    const keys = {
        rawg: api === 'rawg' ? val1 : undefined,
        tgdb: api === 'tgdb' ? val1 : undefined,
        igdbClientId: api === 'igdb' ? val1 : undefined,
        igdbClientSecret: api === 'igdb' ? val2 : undefined,
    };
    try {
        // ✅ 🔴 CORREÇÃO: Para SteamGridDB NÃO PRECISA TESTAR! Apenas salva a chave!
        if (api === 'steamgriddb') {
          statusEl.textContent = '✅ Chave salva com sucesso!'; statusEl.style.color = '#00ff88';
          await window.sagileExtensions.saveApiKeys({ steamgriddb: val1 });
          setTimeout(() => { closeApiKeyInput(); loadApiKeysStatus(); showToast(`API Key SteamGridDB configurada`, 'success'); }, 800);
          return;
        }
        
        const r = await window.sagileExtensions.validateApiKey({ api, keys });
        if (r.ok && r.found > 0) {
            statusEl.textContent = '✅ Funcionando! Salvando...'; statusEl.style.color = '#00ff88';
            await window.sagileExtensions.saveApiKeys(keys);
            setTimeout(() => { closeApiKeyInput(); loadApiKeysStatus(); showToast(`API Key ${API_KEY_CONFIG[api]?.title} configurada`, 'success'); }, 800);
        } else {
            statusEl.textContent = '❌ Chave inválida ou sem permissão.'; statusEl.style.color = '#ff6e9c';
        }
    } catch (err) {
        statusEl.textContent = '❌ Erro: ' + err.message; statusEl.style.color = '#ff6e9c';
    } finally { btn.disabled = false; }
}

async function removeApiKey(api) {
    if (!confirm(`Remover a API key de ${API_KEY_CONFIG[api]?.title}?`)) return;
    if (!window.sagileExtensions) return;
    await window.sagileExtensions.saveApiKeys(
        api === 'rawg' ? { rawg: '' } :
        api === 'tgdb' ? { tgdb: '' } :
        { igdbClientId: '', igdbClientSecret: '' }
    );
    loadApiKeysStatus();
    showToast('API key removida', 'info');
}

async function loadApiKeysStatus() {
    if (!window.sagileExtensions) return;
    try {
        const r = await window.sagileExtensions.getMetadataKeysStatus();
        if (!r.ok) return;
        [{ key: 'rawg', configured: r.rawg }, { key: 'tgdb', configured: r.tgdb }, { key: 'igdb', configured: r.igdbClientId && r.igdbClientSecret }, { key: 'steamgriddb', configured: r.steamgriddb }]
        .forEach(({ key, configured }) => {
            const cap = key.charAt(0).toUpperCase() + key.slice(1);
            const badge = document.getElementById(`apikey${cap}Badge`);
            const removeBtn = document.getElementById(`apikey${cap}RemoveBtn`);
            if (badge) {
                badge.textContent = configured ? '✅ Configurada' : '❌ Não configurada';
                badge.style.background = configured ? 'rgba(0,255,136,0.1)' : 'rgba(255,0,110,0.12)';
                badge.style.color = configured ? '#00ff88' : '#ff6e9c';
                badge.style.borderColor = configured ? 'rgba(0,255,136,0.3)' : 'rgba(255,0,110,0.3)';
            }
            if (removeBtn) removeBtn.style.display = configured ? 'inline-block' : 'none';
        });
    } catch (_) {}
}

document.addEventListener('keydown', e => { if (e.key === 'Escape' && _apikeyCurrentApi) closeApiKeyInput(); });
document.addEventListener('DOMContentLoaded', () => { loadApiKeysStatus(); });

// Recarrega status ao abrir configurações
const _origShowSectionForKeys = window.showSection;
window.showSection = function(id) {
    if (_origShowSectionForKeys) _origShowSectionForKeys(id);
    if (id === 'configuracoes') loadApiKeysStatus();
};

// ===================== SISTEMA DE PERFIS =====================
let _currentProfile = null;

async function initProfileSystem() {
    if (!window.sagileExtensions) return;
    const r = await window.sagileExtensions.getActiveProfile().catch(() => ({ ok: false }));
    if (r.ok && r.profile) {
        _currentProfile = r.profile;
        _applyProfileToUI(r.profile);
    }
    if (window.sagileExtensions.onProfileChanged) {
        window.sagileExtensions.onProfileChanged(({ profile }) => {
            _currentProfile = profile;
            _applyProfileToUI(profile);
            renderHomeLibrary(); updateCarousel();
            if (typeof renderProgressSection === 'function') renderProgressSection();
            showToast(`Perfil "${profile.name}" ativado`, 'success');
        });
    }
}

function _applyProfileToUI(profile) {
    const displayProfile = getProfile();
    displayProfile.name = profile.name.toUpperCase();
    saveProfileData(displayProfile);
    applyProfileToPage();
    // ✅ CORREÇÃO FINAL: NÃO CRIA NOVO ELEMENTO! Atualiza APENAS o que já existe no index.html!
    const avatarEl = document.getElementById('navUserAvatarFallback');
    if (avatarEl) {
        avatarEl.textContent = profile.avatar || '🎮';
    }
    
    // Atualiza também o texto do botão
    const btn = document.getElementById('profileIndicatorBtn');
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (btn) btn.title = `${_t('profile.title')}: ${profile.name}`;
}

async function openProfileSwitcher() {
    if (!window.sagileExtensions) return;
    openModal('profileSwitcherModal');
    const r = await window.sagileExtensions.listProfiles().catch(() => ({ ok: false, profiles: [] }));
    const profiles = r.profiles || [];
    const activeId = r.activeProfileId;
    const list = document.getElementById('profileSwitcherList');
    if (!list) return;
    list.innerHTML = '';
    profiles.forEach(p => {
        const row = document.createElement('button');
        row.type = 'button';
        row.style.cssText = `display:flex;align-items:center;gap:12px;padding:12px 14px;background:${p.id === activeId ? 'rgba(0,212,255,0.12)' : 'rgba(10,14,39,0.6)'};border:1px solid ${p.id === activeId ? 'rgba(0,212,255,0.5)' : 'rgba(0,212,255,0.15)'};border-radius:10px;cursor:pointer;width:100%;text-align:left;color:var(--text-primary);transition:all 0.2s;`;
        const _tps = k => (window.i18n ? window.i18n.t(k) : k);
        const lastUsed = p.lastUsed ? new Date(p.lastUsed).toLocaleDateString(window.i18n ? window.i18n.getCurrentLanguage() : 'pt-BR') : '';
        row.innerHTML = `<span style="font-size:26px;">${p.avatar || '🎮'}</span><div style="flex:1;"><div style="font-weight:700;font-size:14px;">${p.name}</div>${lastUsed ? `<div style="font-size:11px;color:var(--text-secondary);">${_tps('profile.lastAccess')}: ${lastUsed}</div>` : ''}</div>${p.id === activeId ? `<span style="font-size:11px;padding:3px 8px;background:rgba(0,212,255,0.2);border-radius:6px;color:var(--neon-blue);">${_tps('common.active')}</span>` : ''}`;
        row.onclick = async () => {
            if (p.id === activeId) return;
            await window.sagileExtensions.setActiveProfile(p.id);
            closeModal('profileSwitcherModal');
        };
        list.appendChild(row);
    });
}

function goToProfilesScreen() {
    closeModal('profileSwitcherModal');
    try { sessionStorage.removeItem('sagile_intro_done'); } catch (_) {}
    window.location.replace('profiles.html');
}

document.addEventListener('DOMContentLoaded', () => { initProfileSystem(); });

// Re-renderiza componentes dinâmicos ao trocar idioma
window.addEventListener('languageChanged', () => {
    buildHud();
    renderPluginsList();
    extLoadEmulatorsList();
    const gravModal = document.getElementById('gravacaoModal');
    if (gravModal && gravModal.style.display === 'flex') _loadRecordingsGallery();
    const ssModal = document.getElementById('screenshotsModal');
    if (ssModal && ssModal.style.display === 'flex') _loadScreenshotsGallery();
    const updModal = document.getElementById('atualizacoesModal');
    if (updModal && updModal.style.display === 'flex') {
        const btn = document.getElementById('updaterCheckBtn');
        if (btn && !btn.disabled) btn.textContent = `🔍 ${window.i18n.t('tools.updates.check')}`;
    }
    const hint = document.getElementById('settingsSaveHint');
    if (hint && parseFloat(hint.style.opacity) > 0) hint.textContent = window.i18n.t('settings.saved');
});

// ===================== AUTO-UPDATER =====================
let _updaterUnsubscribe = null;

function openAtualizacoesModal() {
    openModal('atualizacoesModal');
    if (window.sagileExtensions) {
        window.sagileExtensions.getAppVersion().then(r => {
            const el = document.getElementById('updaterCurrentVersion');
            if (el) el.textContent = r.ok ? `v${r.version}` : 'desconhecida';
        }).catch(() => {});
    }
    if (_updaterUnsubscribe) _updaterUnsubscribe();
    if (window.sagileExtensions?.onUpdaterStatus) {
        _updaterUnsubscribe = window.sagileExtensions.onUpdaterStatus(_onUpdaterEvent);
    }
}

function closeAtualizacoesModal() {
    closeModal('atualizacoesModal');
    if (_updaterUnsubscribe) { _updaterUnsubscribe(); _updaterUnsubscribe = null; }
}

function _onUpdaterEvent(data) {
    const icon = document.getElementById('updaterIcon');
    const status = document.getElementById('updaterStatus');
    const sub = document.getElementById('updaterSub');
    const progWrap = document.getElementById('updaterProgressWrap');
    const progBar = document.getElementById('updaterProgressBar');
    const progLabel = document.getElementById('updaterProgressLabel');
    const checkBtn = document.getElementById('updaterCheckBtn');
    const downloadBtn = document.getElementById('updaterDownloadBtn');
    const installBtn = document.getElementById('updaterInstallBtn');
    const hide = el => { if (el) el.style.display = 'none'; };
    const show = (el, d = 'inline-block') => { if (el) el.style.display = d; };
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    switch (data.event) {
        case 'checking':
            if (icon) icon.textContent = '🔍'; if (status) status.textContent = _t('tools.updates.checking');
            hide(progWrap); hide(downloadBtn); hide(installBtn); if (checkBtn) checkBtn.disabled = true; break;
        case 'available':
            if (icon) icon.textContent = '🆕'; if (status) status.textContent = _t('tools.updates.newVersion').replace('{{version}}', data.version);
            if (sub) sub.textContent = _t('tools.updates.downloadPrompt');
            hide(progWrap); hide(checkBtn); show(downloadBtn); hide(installBtn);
            showToast(_t('toast.updateAvailable').replace('{{version}}', data.version), 'info', 6000); break;
        case 'not-available':
            if (icon) icon.textContent = '✅'; if (status) status.textContent = _t('tools.updates.upToDate');
            hide(progWrap); hide(downloadBtn); hide(installBtn);
            if (checkBtn) { checkBtn.disabled = false; checkBtn.textContent = `🔍 ${_t('tools.updates.check')}`; } break;
        case 'progress':
            if (icon) icon.textContent = '⬇️'; if (status) status.textContent = _t('tools.updates.downloading');
            show(progWrap, 'block');
            if (progBar) progBar.style.width = `${data.percent}%`;
            if (progLabel) { const mb = v => (v/1024/1024).toFixed(1); progLabel.textContent = `${mb(data.transferred)} MB / ${mb(data.total)} MB (${data.percent}%)`; }
            hide(downloadBtn); hide(installBtn); break;
        case 'downloaded':
            if (icon) icon.textContent = '✅'; if (status) status.textContent = _t('tools.updates.downloaded').replace('{{version}}', data.version);
            if (sub) sub.textContent = _t('tools.updates.installPrompt');
            hide(progWrap); hide(checkBtn); hide(downloadBtn); show(installBtn);
            showToast(_t('toast.updateDownloaded'), 'success', 6000); break;
        case 'error':
            if (icon) icon.textContent = '❌'; if (status) status.textContent = _t('tools.updates.error');
            if (sub) sub.textContent = data.message || '';
            hide(progWrap); hide(downloadBtn); hide(installBtn);
            if (checkBtn) { checkBtn.disabled = false; checkBtn.textContent = `🔍 ${_t('tools.updates.check')}`; } break;
    }
}

async function checkForUpdates() {
    if (!window.sagileExtensions) return;
    const btn = document.getElementById('updaterCheckBtn');
    const _t = k => (window.i18n ? window.i18n.t(k) : k);
    if (btn) { btn.disabled = true; btn.textContent = _t('tools.updates.checking'); }
    const r = await window.sagileExtensions.checkForUpdates().catch(() => ({ ok: false, error: 'Falha na conexão.' }));
    if (r.dev) {
        const icon = document.getElementById('updaterIcon');
        const status = document.getElementById('updaterStatus');
        const sub = document.getElementById('updaterSub');
        if (icon) icon.textContent = '🛠️';
        if (status) status.textContent = _t('tools.updates.devMode');
        if (sub) sub.textContent = _t('tools.updates.devModeHint');
        if (btn) { btn.disabled = false; btn.textContent = `🔍 ${_t('tools.updates.check')}`; }
        return;
    }
    if (!r.ok) _onUpdaterEvent({ event: 'error', message: r.error });
}

async function downloadUpdate() {
    if (!window.sagileExtensions) return;
    const btn = document.getElementById('updaterDownloadBtn');
    if (btn) btn.disabled = true;
    await window.sagileExtensions.downloadUpdate().catch(() => {});
}

async function installUpdate() {
    if (!window.sagileExtensions) return;
    await window.sagileExtensions.installUpdate().catch(() => {});
}

document.addEventListener('DOMContentLoaded', () => {
    if (window.sagileExtensions?.onUpdaterStatus) {
        window.sagileExtensions.onUpdaterStatus(data => {
            if (data.event === 'available') showToast(
                (window.i18n ? window.i18n.t('toast.updateAvailable') : 'Nova versão v{{version}} disponível! Vá em Ferramentas > Atualizações.').replace('{{version}}', data.version),
                'info', 8000
            );
        });
    }
});
