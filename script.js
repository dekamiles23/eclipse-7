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

function getProfile() {
    try {
        return JSON.parse(localStorage.getItem(PROFILE_KEY)) || { name: 'RODRIGO', avatar: null };
    } catch { return { name: 'RODRIGO', avatar: null }; }
}

function saveProfileData(data) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(data));
}

function applyProfileToPage() {
    const profile = getProfile();
    document.querySelectorAll('.username, #usernameDisplay, #navUsernameBelow').forEach(el => {
        el.textContent = profile.name;
    });
    if (profile.avatar) {
        document.querySelectorAll('.user-avatar, #editProfileAvatarPreview').forEach(el => {
            el.src = profile.avatar;
        });
    }
    const nameInput = document.getElementById('profileName');
    if (nameInput) nameInput.value = profile.name;
}

document.addEventListener('DOMContentLoaded', () => {
    applyProfileToPage();
    renderHomeLibrary();
    updateCarousel();
    // BGM
    const bgm = document.getElementById('bgm');
    if (bgm) bgm.volume = 0.3;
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
    applyProfileToPage();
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

function saveProfile() {
    const name = (document.getElementById('profileName')?.value || '').trim();
    const preview = document.getElementById('editProfileAvatarPreview');
    const profile = getProfile();
    if (name) profile.name = name.toUpperCase();
    if (preview && preview.src && !preview.src.endsWith('undefined')) profile.avatar = preview.src;
    saveProfileData(profile);
    applyProfileToPage();
    closeEditProfileModal();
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

let isRecording = false;
let recordingInterval = null;
let recordingSeconds = 0;

function toggleRecording() {
    const btn = document.getElementById('recordBtn');
    const status = document.getElementById('recordingStatus');
    const timeEl = document.getElementById('recordingTime');
    isRecording = !isRecording;
    if (isRecording) {
        btn.textContent = '⏹ Parar Gravação';
        btn.classList.add('recording');
        if (status) status.style.display = 'block';
        recordingSeconds = 0;
        recordingInterval = setInterval(() => {
            recordingSeconds++;
            const m = String(Math.floor(recordingSeconds / 60)).padStart(2, '0');
            const s = String(recordingSeconds % 60).padStart(2, '0');
            if (timeEl) timeEl.textContent = `${m}:${s}`;
        }, 1000);
    } else {
        btn.innerHTML = '<i class="lucide lucide-circle" style="color:#ff006e;"></i> Iniciar Gravação';
        btn.classList.remove('recording');
        if (status) status.style.display = 'none';
        clearInterval(recordingInterval);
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

function openBibliotecaModal() { openModal('bibliotecaModal'); }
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
    alert(`Configurações de ${type} salvas!`);
}

// ===================== JOGOS - MODAIS =====================
function openLojaModal() { openModal('lojaModal'); }
function closeLojaModal() { closeModal('lojaModal'); }

function openScreenshotsModal() { openModal('screenshotsModal'); }
function closeScreenshotsModal() { closeModal('screenshotsModal'); }

function openAtivarCodigoModal() { openModal('ativarCodigoModal'); }
function closeAtivarCodigoModal() { closeModal('ativarCodigoModal'); }

function openAdicionarJogoModal() { openModal('adicionarJogoModal'); }
function closeAdicionarJogoModal() { closeModal('adicionarJogoModal'); }

function openMetadadosModal() { openModal('metadadosModal'); }
function closeMetadadosModal() { closeModal('metadadosModal'); }

function ativarCodigo() {
    const code = document.getElementById('codigoJogo')?.value.trim();
    if (code) { alert(`Código "${code}" ativado!`); closeAtivarCodigoModal(); }
}

function salvarNovoJogo() {
    const titulo = document.getElementById('jogoTitulo')?.value.trim();
    if (!titulo) { alert('Informe o título do jogo.'); return; }
    alert(`Jogo "${titulo}" adicionado à biblioteca!`);
    closeAdicionarJogoModal();
}


function openEditorConfigModal() { openModal('editorConfigModal'); }
function closeEditorConfigModal() { closeModal('editorConfigModal'); }

function openTesteControleModal() { openModal('testeControleModal'); }
function closeTesteControleModal() { closeModal('testeControleModal'); }

function openBaixarCapasModal() { openModal('baixarCapasModal'); }
function closeBaixarCapasModal() { closeModal('baixarCapasModal'); }

function openPatchesModal() { openModal('patchesModal'); }
function closePatchesModal() { closeModal('patchesModal'); }

function openTrapacasModal() { openModal('trapacasModal'); }
function closeTrapacasModal() { closeModal('trapacasModal'); }

function openHackingSpeedModal() { openModal('hackingSpeedModal'); }
function closeHackingSpeedModal() { closeModal('hackingSpeedModal'); }

function openAtualizacoesModal() { openModal('atualizacoesModal'); }
function closeAtualizacoesModal() { closeModal('atualizacoesModal'); }

function openExtenssoesModal() { openModal('extensoesModal'); extLoadEmulatorsList(); renderHomeLibrary(); }
function closeExtenssoesModal() { closeModal('extensoesModal'); }

function openGravacaoModal() { openModal('gravacaoModal'); }
function closeGravacaoModal() { closeModal('gravacaoModal'); }

function updateEmulatorSpeed(val) {
    const el = document.getElementById('speedValue');
    if (el) el.textContent = parseFloat(val).toFixed(1) + 'x';
}
function resetEmulatorSpeed() {
    const slider = document.getElementById('speedSlider');
    if (slider) { slider.value = 1; updateEmulatorSpeed(1); }
}

function saveConfigFile() { alert('Configuração salva!'); closeEditorConfigModal(); }
function applyPatch(btn) { btn.textContent = '✓ Aplicado'; btn.disabled = true; }
function applyCheat() { alert('Trapaça aplicada!'); closeTrapacasModal(); }
function downloadCoverFromLink() {
    const url = document.getElementById('coverLinkInput')?.value.trim();
    if (url) alert('Capa baixada: ' + url);
}
function downloadCapasOnline(btn) { btn.textContent = 'Baixando...'; setTimeout(() => { btn.textContent = '✓ Concluído'; }, 2000); }
function addManualPatch() { alert('Patch adicionado!'); }
function downloadMetadadosOnline() { alert('Metadados baixados!'); }
function criarNovoCartao() { alert('Novo cartão de memória criado!'); }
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

// ===================== AMIGOS =====================
function openFriendsModal() {
    openModal('friendsModal');
    const code = 'E7-' + Math.random().toString(36).substr(2, 4).toUpperCase() + '-' + Math.random().toString(36).substr(2, 4).toUpperCase();
    const el = document.getElementById('userFriendCode');
    if (el) el.textContent = code;
}
function closeFriendsModal() { closeModal('friendsModal'); }
function addFriendByCode() {
    const input = document.getElementById('friendCodeInput');
    if (input?.value.trim()) { alert('Convite enviado para: ' + input.value.trim()); input.value = ''; }
}
function copyFriendCode() {
    const code = document.getElementById('userFriendCode')?.textContent;
    if (code) navigator.clipboard.writeText(code).then(() => alert('Código copiado: ' + code));
}
function switchFriendsTab(tab) {
    document.querySelectorAll('.friend-tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    const map = { online: '0 amigos online', all: '0 amigos', requests: '0 solicitações' };
    const el = document.getElementById('friendsCount');
    if (el) el.textContent = map[tab] || '';
}

// ===================== NOTIFICAÇÕES =====================
function openNotifications() { alert('Notificações em desenvolvimento...'); }

// ===================== SCREENSHOTS =====================
function takeScreenshot() {
    const filename = `screenshot_${Date.now()}.png`;
    addScreenshotToGallery(filename);
    showScreenshotNotification(filename);
}
function addScreenshotToGallery(filename) {
    const gallery = document.getElementById('screenshotGallery');
    if (!gallery) return;
    gallery.querySelector('.gallery-empty')?.remove();
    const item = document.createElement('div');
    item.className = 'screenshot-item';
    item.innerHTML = `<p style="color:var(--text-primary);font-size:13px;">${filename}</p><p style="color:var(--text-secondary);font-size:11px;">${new Date().toLocaleString('pt-BR')}</p>`;
    gallery.appendChild(item);
}
function showScreenshotNotification(filename) {
    const n = document.createElement('div');
    n.style.cssText = 'position:fixed;bottom:20px;right:20px;background:rgba(26,31,58,0.95);border:1px solid var(--neon-blue);border-radius:8px;padding:12px 16px;color:#fff;z-index:10000;';
    n.textContent = '📷 Screenshot: ' + filename;
    document.body.appendChild(n);
    setTimeout(() => n.remove(), 3000);
}
document.addEventListener('keydown', e => { if (e.key === 'F10') { e.preventDefault(); takeScreenshot(); } });

// ===================== FUNDO PERSONALIZADO =====================
function resetBackground() {
    localStorage.removeItem('customBackground');
    const defaultUrl = 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1920&h=1080&fit=crop';
    const overlay = document.querySelector('[data-bg-overlay]');
    if (overlay) overlay.style.backgroundImage = `url('${defaultUrl}')`;
    alert('Fundo restaurado para o padrão');
}

document.addEventListener('DOMContentLoaded', function () {
    const bgInput = document.getElementById('backgroundImageInput');
    if (bgInput) {
        bgInput.addEventListener('change', function (e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
                localStorage.setItem('customBackground', ev.target.result);
                applyBgOverlay(ev.target.result);
            };
            reader.readAsDataURL(file);
        });
    }
    const saved = localStorage.getItem('customBackground');
    if (saved) applyBgOverlay(saved);
});

function applyBgOverlay(url) {
    const overlay = document.querySelector('[data-bg-overlay]');
    if (overlay) overlay.style.backgroundImage = `url('${url}')`;
}

// ===================== SAIR =====================
function exitApplication() {
    if (window.electronAPI) window.electronAPI.quit();
    else window.close();
}

// ===================== CONQUISTAS =====================
function loadConquistasRetroAchievements() {
    const status = document.getElementById('conquistasRaStatus');
    const list = document.getElementById('conquistasRaList');
    if (status) status.textContent = 'Carregando...';
    if (list) list.innerHTML = '';
    const user = localStorage.getItem('ra_username') || '';
    const key = localStorage.getItem('ra_apikey') || '';
    if (!user || !key) {
        if (status) status.textContent = 'Configure usuário e API Key em Configurações.';
        return;
    }
    fetch(`https://retroachievements.org/API/API_GetUserRecentlyPlayedGames.php?z=${user}&y=${key}&c=10`)
        .then(r => r.json())
        .then(data => {
            if (status) status.textContent = `${data.length} jogos recentes encontrados.`;
            data.forEach(game => {
                const row = document.createElement('div');
                row.className = 'conquistas-ra-row';
                row.innerHTML = `<div class="conquistas-ra-title">${game.Title}</div><div class="conquistas-ra-meta">${game.NumAchieved || 0}/${game.NumPossibleAchievements} conquistas</div>`;
                if (list) list.appendChild(row);
            });
        })
        .catch(() => { if (status) status.textContent = 'Erro ao carregar conquistas.'; });
}

// ===================== SALVAR CONFIGURAÇÕES =====================
function saveSettings() {
    const user = document.getElementById('raUsernameInput')?.value.trim();
    const key = document.getElementById('raApiKeyInput')?.value.trim();
    if (user) localStorage.setItem('ra_username', user);
    if (key) localStorage.setItem('ra_apikey', key);
    const hint = document.getElementById('settingsSaveHint');
    if (hint) { hint.textContent = 'Salvo!'; hint.style.opacity = 1; setTimeout(() => hint.style.opacity = 0, 2000); }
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
    if (!folder) { alert('Selecione uma pasta primeiro.'); return; }
    if (!window.sagileExtensions) { alert('Função disponível apenas no app Electron.'); return; }
    if (statusEl) statusEl.textContent = 'Escaneando...';
    window.sagileExtensions.scanFolder(folder).then(r => {
        if (!r.ok) { if (statusEl) statusEl.textContent = 'Erro: ' + r.error; return; }
        if (statusEl) statusEl.textContent = `${r.added} novo(s) item(ns) adicionado(s). Total: ${r.items.length}`;
        if (listEl) {
            listEl.innerHTML = '';
            r.items.slice(0, 60).forEach(it => {
                const li = document.createElement('li');
                li.style.cssText = 'padding:4px 0;border-bottom:1px solid rgba(0,212,255,0.1);';
                li.textContent = it.title || it.path.split(/[\\/]/).pop();
                listEl.appendChild(li);
            });
        }
        renderHomeLibrary();
    }).catch(err => { if (statusEl) statusEl.textContent = 'Erro: ' + err.message; });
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
    }).then(() => {
        alert(`Emulador "${name}" adicionado!`);
        document.getElementById('extEmuName').value = '';
        document.getElementById('extEmuExe').value = '';
        document.getElementById('extEmuExts').value = '';
        extLoadEmulatorsList();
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
        const list = (r.ok && r.data?.emulators) ? r.data.emulators.filter(e => e.id !== emuId) : [];
        return window.sagileExtensions.saveEmulators(list);
    }).then(() => {
        extLoadEmulatorsList();
        renderHomeLibrary();
    }).catch(err => alert('Erro: ' + err.message));
}

function extLoadEmulatorsList() {
    if (!window.sagileExtensions) return;
    const ul = document.getElementById('extEmulatorsList');
    if (!ul) return;
    window.sagileExtensions.getEmulators().then(r => {
        ul.innerHTML = '';
        const list = (r.ok && r.data?.emulators) ? r.data.emulators : [];
        if (!list.length) { ul.innerHTML = '<li style="color:var(--text-secondary)">Nenhum emulador cadastrado.</li>'; return; }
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

function renderHomeLibrary() {
    if (!window.sagileExtensions) return;
    window.sagileExtensions.getLibrary().then(libR => {
        const grid = document.getElementById('homeAppLibraryGrid');
        const empty = document.getElementById('homeAppLibraryEmpty');
        if (!grid) return;
        const items = (libR.ok && libR.data?.items) ? libR.data.items.filter(i => !i.hidden) : [];
        if (!items.length) {
            grid.innerHTML = '';
            if (empty) empty.hidden = false;
            return;
        }
        if (empty) empty.hidden = true;
        grid.innerHTML = '';

        // Carrega emuladores para resolver conflitos de múltiplos emuladores por extensão
        window.sagileExtensions.getEmulators().then(emuR => {
            const emulators = (emuR.ok && emuR.data?.emulators) ? emuR.data.emulators : [];

            items.forEach(it => {
                const title = it.title || it.displayName || it.path.split(/[\\/]/).pop();
                const ext = (it.extension || '').toLowerCase();

                // Descobre emuladores compatíveis com este item
                const compatibles = emulators.filter(em =>
                    Array.isArray(em.supportedExtensions) &&
                    em.supportedExtensions.some(e => {
                        const n = e.startsWith('.') ? e : '.' + e;
                        return n === ext;
                    })
                );

                const tile = document.createElement('button');
                tile.className = 'home-app-library-tile';
                tile.title = title;
                tile.innerHTML = `
                    <div class="home-app-library-cover-wrap">
                        <div class="home-app-library-cover-fallback" style="display:flex">${title[0].toUpperCase()}</div>
                    </div>
                    <span class="home-app-library-title-overlay">${title}</span>
                    <span class="home-app-library-type-pill">${ext}</span>
                `;

                // Capa local
                if (it.localCoverPath) {
                    window.sagileExtensions.toFileUrl(it.localCoverPath).then(fr => {
                        if (!fr.ok) return;
                        const fallback = tile.querySelector('.home-app-library-cover-fallback');
                        const img = document.createElement('img');
                        img.className = 'home-app-library-cover';
                        img.src = fr.url;
                        img.alt = title;
                        if (fallback) { fallback.style.display = 'none'; fallback.parentNode.insertBefore(img, fallback); }
                    });
                } else {
                    fetchGameCover(title).then(url => {
                        if (!url) return;
                        const fallback = tile.querySelector('.home-app-library-cover-fallback');
                        if (!fallback) return;
                        const img = document.createElement('img');
                        img.className = 'home-app-library-cover';
                        img.src = url; img.alt = title;
                        img.onerror = () => img.remove();
                        fallback.style.display = 'none';
                        fallback.parentNode.insertBefore(img, fallback);
                    });
                }

                tile.onclick = () => launchLibraryItem(it, compatibles);
                grid.appendChild(tile);
            });
        });
    });
}

function launchLibraryItem(item, compatibles) {
    if (!window.sagileExtensions) return;

    // .exe roda direto
    if (item.type === 'exe' || (item.extension || '').toLowerCase() === '.exe') {
        window.sagileExtensions.launchItem({ path: item.path, type: 'exe' })
            .catch(err => alert('Erro ao abrir: ' + err.message));
        return;
    }

    // Nenhum emulador compatível
    if (!compatibles.length) {
        alert('Nenhum emulador cadastrado para este tipo de arquivo ("' + (item.extension || '') + '").\nCadastre um emulador em Ferramentas → Extensões.');
        return;
    }

    // Um único emulador — abre direto
    if (compatibles.length === 1) {
        window.sagileExtensions.launchItem({ path: item.path, type: item.type || 'rom', emulatorId: compatibles[0].id })
            .catch(err => alert('Erro ao abrir: ' + err.message));
        return;
    }

    // Múltiplos emuladores — pergunta qual usar
    const title = item.title || item.path.split(/[\\/]/).pop();
    const options = compatibles.map((em, i) => `${i + 1}. ${em.name}`).join('\n');
    const choice = prompt(`Qual emulador usar para "${title}"?\n\n${options}\n\nDigite o número:`);
    const idx = parseInt(choice) - 1;
    if (isNaN(idx) || idx < 0 || idx >= compatibles.length) return;
    window.sagileExtensions.launchItem({ path: item.path, type: item.type || 'rom', emulatorId: compatibles[idx].id })
        .catch(err => alert('Erro ao abrir: ' + err.message));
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

    if (capaPath) {
        window.sagileExtensions.applyCustomCover({ itemPath: execPath, sourcePath: capaPath })
            .then(r => finalize(r.ok ? r.localCoverPath : null))
            .catch(() => finalize(null));
    } else {
        finalize(null);
    }
}

function extPickExeFolder() {
    if (!window.sagileExtensions) { alert('Disponível apenas no app Electron.'); return; }
    window.sagileExtensions.selectFolder().then(r => {
        if (r.ok) { const el = document.getElementById('extExeScanFolder'); if (el) el.value = r.path; }
    });
}

function extScanExeFolder() {
    const folder = document.getElementById('extExeScanFolder')?.value.trim();
    const statusEl = document.getElementById('extExeScanStatus');
    const listEl = document.getElementById('extExeList');
    if (!folder) { alert('Selecione uma pasta primeiro.'); return; }
    if (!window.sagileExtensions) { alert('Disponível apenas no app Electron.'); return; }
    if (statusEl) statusEl.textContent = 'Escaneando .exe...';
    window.sagileExtensions.scanFolderShallow(folder).then(r => {
        if (!r.ok) { if (statusEl) statusEl.textContent = 'Erro: ' + r.error; return; }
        const exes = r.items.filter(i => (i.extension || '').toLowerCase() === '.exe');
        if (statusEl) statusEl.textContent = `${exes.length} programa(s) .exe encontrado(s). ${r.added} novo(s) adicionado(s).`;
        if (listEl) {
            listEl.innerHTML = '';
            exes.slice(0, 60).forEach(it => {
                const li = document.createElement('li');
                li.style.cssText = 'padding:4px 0;border-bottom:1px solid rgba(0,212,255,0.1);';
                li.textContent = it.path.split(/[\\/]/).pop();
                listEl.appendChild(li);
            });
        }
        renderHomeLibrary();
        updateCarousel();
    }).catch(err => { if (statusEl) statusEl.textContent = 'Erro: ' + err.message; });
}

// ===================== CAROUSEL "O QUE HÁ DE NOVO" =====================
function clearCarouselGames() {
    if (!confirm('Remover os jogos do carousel "O que há de novo"? Os arquivos não serão apagados.')) return;
    document.querySelectorAll('.cover-tile-dynamic').forEach(el => el.remove());
}

function clearScannedLibrary() {
    if (!confirm('Limpar a biblioteca escaneada? Os arquivos não serão apagados do computador.')) return;
    if (!window.sagileExtensions) return;
    // Marca todos os itens como hidden (não apaga do disco)
    window.sagileExtensions.getLibrary().then(r => {
        const items = (r.ok && r.data?.items) ? r.data.items : [];
        const patches = items.map(it =>
            window.sagileExtensions.patchLibraryItem({ itemPath: it.path, patch: { hidden: true } })
        );
        return Promise.all(patches);
    }).then(() => {
        renderHomeLibrary();
        updateCarousel();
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
        const current = item.title || item.displayName || item.path.split(/[\\/]/).pop();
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
    const carousel = document.getElementById('sistemaCoverCarousel');
    if (!carousel) return;

    Promise.all([
        window.sagileExtensions.getLibrary(),
        window.sagileExtensions.getEmulators()
    ]).then(([libR, emuR]) => {
        const items = (libR.ok && libR.data?.items) ? libR.data.items.filter(i => !i.hidden) : [];
        const emulators = (emuR.ok && emuR.data?.emulators) ? emuR.data.emulators : [];

        // Remove tiles dinâmicos anteriores (mantém o tile da PS Store e o tile +)
        carousel.querySelectorAll('.cover-tile-dynamic').forEach(el => el.remove());

        // Insere antes do tile +
        const addTile = carousel.querySelector('[data-action="add-game"]');

        items.slice(0, 8).forEach(it => {
            const title = it.title || it.displayName || it.path.split(/[\\/]/).pop();
            const ext = (it.extension || '').toLowerCase();
            const compatibles = emulators.filter(em =>
                Array.isArray(em.supportedExtensions) &&
                em.supportedExtensions.some(e => (e.startsWith('.') ? e : '.' + e) === ext)
            );

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cover-tile cover-tile-dynamic';
            btn.title = title;
            btn.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:700;color:rgba(0,212,255,0.4);background:linear-gradient(160deg,#1a2040,#0a0e27);" id="carouselFallback_${it.path.length}">${title[0].toUpperCase()}</div>`;
            btn.onclick = () => launchLibraryItem(it, compatibles);
            btn.addEventListener('contextmenu', e => openCarouselCtxMenu(e, it));

            // Capa
            if (it.localCoverPath && window.sagileExtensions) {
                window.sagileExtensions.toFileUrl(it.localCoverPath).then(fr => {
                    if (!fr.ok) return;
                    const img = document.createElement('img');
                    img.src = fr.url; img.alt = title;
                    img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
                    btn.innerHTML = '';
                    btn.appendChild(img);
                });
            } else {
                fetchGameCover(title).then(url => {
                    if (!url) return;
                    const img = document.createElement('img');
                    img.src = url; img.alt = title;
                    img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
                    img.onerror = () => img.remove();
                    btn.innerHTML = '';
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
        ? [ { label: 'A', idx: 0, color: '#6dc86d', hint: 'Confirmar' },
            { label: 'B', idx: 1, color: '#e05555', hint: 'Voltar'    } ]
        : [ { label: '✕', idx: 0, color: '#6aa0e6', hint: 'Confirmar' },
            { label: '○', idx: 1, color: '#dc3c3c', hint: 'Voltar'    } ];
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
        if (status) status.textContent = `Controle conectado: ${e.gamepad.id}`;
        if (!_gpRaf) _gpLoop();
    });
    window.addEventListener('gamepaddisconnected', () => {
        const status = document.getElementById('ctrlTestStatus');
        if (status) status.textContent = 'Nenhum controle detectado';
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

function applyLibFilter() {
    const name = (document.getElementById('libFilterName')?.value || '').toLowerCase();
    const cat  = document.getElementById('libFilterCat')?.value || '';
    const plat = document.getElementById('libFilterPlat')?.value || '';
    const grid = document.getElementById('homeAppLibraryGrid');
    if (!grid) return;
    grid.querySelectorAll('.home-app-library-tile').forEach(tile => {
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

// ===================== SEÇÃO DADOS DE PROGRESSO =====================
async function renderProgressSection() {
    if (!window.GameData || !window.sagileExtensions) return;
    const libR = await window.sagileExtensions.getLibrary().catch(() => ({ ok: false }));
    const items = (libR.ok && libR.data?.items) ? libR.data.items.filter(i => !i.hidden) : [];
    if (!items.length) return;

    const stats = await window.GameData.getProgressStats(items);

    const mostPlayedEl = document.getElementById('progressMostPlayed');
    const totalAchEl   = document.getElementById('progressTotalAchievements');
    const listEl       = document.getElementById('progressGamesList');

    if (mostPlayedEl) {
        mostPlayedEl.textContent = stats.mostPlayed
            ? `${stats.mostPlayed.title || stats.mostPlayed.path.split(/[\\/]/).pop()} (${window.GameData.formatPlaytime(stats.mostPlayedTime)})`
            : '—';
    }
    if (totalAchEl) totalAchEl.textContent = stats.totalAchievements;

    if (listEl) {
        listEl.innerHTML = '';
        stats.sortedByPlaytime.slice(0, 20).forEach((item, idx) => {
            const title = item.title || item.displayName || item.path.split(/[\\/]/).pop();
            const statusClass = item.status === 'jogando' ? 'status-jogando' : item.status === 'completo' ? 'status-completo' : '';
            const statusLabel = window.GameData.STATUS_LABELS[item.status] || 'Não iniciado';
            const row = document.createElement('div');
            row.className = 'progress-game-row';
            row.innerHTML = `
                <span class="progress-game-rank">#${idx + 1}</span>
                <span class="progress-game-name" title="${title}">${title}</span>
                <span class="progress-game-time">${window.GameData.formatPlaytime(item.playtime)}</span>
                <button class="progress-game-status ${statusClass}" data-gameid="${item.gameId}" onclick="cycleGameStatus(this,'${item.gameId}')">${statusLabel}</button>
            `;
            listEl.appendChild(row);
        });
    }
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
        list.innerHTML = '<div class="plugins-empty">vazio</div>';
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

const _origClearScanned = window.clearScannedLibrary;
window.clearScannedLibrary = function() {
    if (!confirm('Limpar a biblioteca escaneada? Os arquivos não serão apagados do computador.')) return;
    if (!window.sagileExtensions) return;
    window.sagileExtensions.getLibrary().then(r => {
        const items = (r.ok && r.data?.items) ? r.data.items : [];
        return Promise.all(items.map(it =>
            window.sagileExtensions.patchLibraryItem({ itemPath: it.path, patch: { hidden: true } })
        ));
    }).then(() => {
        renderHomeLibrary();
        updateCarousel();
        showToast('Jogos removidos', 'info');
    });
};

// Sobrescreve salvarNovoJogo para mostrar toast
const _origSalvarNovoJogo = window.salvarNovoJogo;
window.salvarNovoJogo = function() {
    const titulo = document.getElementById('jogoTitulo')?.value.trim();
    if (!titulo) { alert('Informe o título do jogo.'); return; }
    const execPath = document.getElementById('caminhoExecucao')?.value.trim();
    if (!execPath) { alert('Selecione o executável ou URL do jogo.'); return; }
    if (!window.sagileExtensions) { alert('Função disponível apenas no app Electron.'); return; }

    const extMatch = execPath.match(/\.([^.\\/]+)$/);
    const ext = extMatch ? '.' + extMatch[1].toLowerCase() : '.exe';
    const capaPreview = document.getElementById('capaPreview');
    const capaPath = capaPreview?.dataset.path || null;

    const finalize = (localCoverPath) => {
        const newItem = {
            path: execPath, type: 'exe', extension: ext,
            displayName: titulo, title: titulo,
            ...(localCoverPath ? { localCoverPath } : {})
        };
        window.sagileExtensions.getLibrary().then(libR => {
            const existing = (libR.ok && libR.data?.items) ? libR.data.items : [];
            const alreadyExists = existing.some(i => i.path.toLowerCase() === execPath.toLowerCase());
            if (alreadyExists) {
                return window.sagileExtensions.patchLibraryItem({
                    itemPath: execPath,
                    patch: { displayName: titulo, title: titulo, hidden: false, ...(localCoverPath ? { localCoverPath } : {}) }
                });
            } else {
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
            renderProgressSection();
        }).catch(err => alert('Erro ao salvar: ' + err.message));
    };

    if (capaPath) {
        window.sagileExtensions.applyCustomCover({ itemPath: execPath, sourcePath: capaPath })
            .then(r => finalize(r.ok ? r.localCoverPath : null))
            .catch(() => finalize(null));
    } else {
        finalize(null);
    }
};

// ===================== INICIALIZAÇÃO DAS NOVAS FEATURES =====================
document.addEventListener('DOMContentLoaded', () => {
    // Seção de progresso
    renderProgressSection();

    // Escuta sessões de jogo encerradas para atualizar progresso e verificar conquistas
    if (window.sagileExtensions && window.sagileExtensions.onGameSessionEnded) {
        window.sagileExtensions.onGameSessionEnded(async ({ gameId, elapsed }) => {
            if (!window.GameData) return;
            const playtime = await window.GameData.getPlaytime(gameId);
            const newUnlocked = await window.GameData.checkAutoAchievements(gameId, playtime);
            newUnlocked.forEach(id => {
                const ach = window.GameData.getAchievements && null; // só toast
                showToast(`🏆 Conquista desbloqueada!`, 'achievement');
            });
            renderProgressSection();
        });
    }
});

// ===================== LAUNCH COM GAMEID + INTRO DE VÍDEO =====================
// Sobrescreve launchLibraryItem para passar gameId e suportar intro de vídeo
(function() {
    const _orig = window.launchLibraryItem || launchLibraryItem;
    window.launchLibraryItem = function(item, compatibles) {
        if (!window.sagileExtensions) return;
        const gameId = window.GameData ? window.GameData.gameIdFromItem(item) : null;

        const doLaunch = async () => {
            if (item.type === 'exe' || (item.extension || '').toLowerCase() === '.exe') {
                await window.sagileExtensions.launchItem({ path: item.path, type: 'exe', gameId });
                return;
            }
            if (!compatibles.length) {
                alert('Nenhum emulador cadastrado para este tipo de arquivo ("' + (item.extension || '') + '").\nCadastre um emulador em Ferramentas → Extensões.');
                return;
            }
            if (compatibles.length === 1) {
                await window.sagileExtensions.launchItem({ path: item.path, type: item.type || 'rom', emulatorId: compatibles[0].id, gameId });
                return;
            }
            const title = item.title || item.path.split(/[\\\/]/).pop();
            const options = compatibles.map((em, i) => `${i + 1}. ${em.name}`).join('\n');
            const choice = prompt(`Qual emulador usar para "${title}"?\n\n${options}\n\nDigite o número:`);
            const idx = parseInt(choice) - 1;
            if (isNaN(idx) || idx < 0 || idx >= compatibles.length) return;
            await window.sagileExtensions.launchItem({ path: item.path, type: item.type || 'rom', emulatorId: compatibles[idx].id, gameId });
        };

        if (window.GameData) {
            window.GameData.playIntroAndLaunch(item, compatibles, doLaunch).catch(err => alert('Erro ao abrir: ' + err.message));
        } else {
            doLaunch().catch(err => alert('Erro ao abrir: ' + err.message));
        }
    };
})();

// ===================== SISTEMA DE DOWNLOAD DE CAPAS =====================
let _coversProgressUnsubscribe = null;
let _coversDownloading = false;

function openBaixarCapasModal() {
    openModal('baixarCapasModal');
    onCoversPlatformChange();
}

function closeBaixarCapasModal() {
    closeModal('baixarCapasModal');
    if (_coversProgressUnsubscribe) {
        _coversProgressUnsubscribe();
        _coversProgressUnsubscribe = null;
    }
}

async function onCoversPlatformChange() {
    const platform = document.getElementById('coversPlatformSelect')?.value;
    const countEl = document.getElementById('coversPlatformCount');
    if (!countEl || !platform || !window.sagileExtensions) return;

    countEl.textContent = 'Contando jogos...';
    try {
        const r = await window.sagileExtensions.countCoversByPlatform(platform);
        if (r.ok) {
            countEl.textContent = `${r.total} jogo(s) encontrado(s) nesta plataforma — ${r.missing} sem capa`;
        } else {
            countEl.textContent = 'Não foi possível contar os jogos.';
        }
    } catch (_) {
        countEl.textContent = '';
    }
}

async function startCoversDownload() {
    if (_coversDownloading) return;
    if (!window.sagileExtensions) {
        alert('Disponível apenas no app Electron.');
        return;
    }

    const platform = document.getElementById('coversPlatformSelect')?.value;
    const onlyMissing = document.querySelector('input[name="coversMode"]:checked')?.value !== 'all';

    if (!platform) return;

    _coversDownloading = true;

    const btn = document.getElementById('coversDownloadBtn');
    const progressWrap = document.getElementById('coversProgressWrap');
    const progressLabel = document.getElementById('coversProgressLabel');
    const progressCount = document.getElementById('coversProgressCount');
    const progressBar = document.getElementById('coversProgressBar');
    const currentGame = document.getElementById('coversCurrentGame');
    const resultEl = document.getElementById('coversResult');

    if (btn) { btn.disabled = true; btn.textContent = 'Baixando...'; }
    if (progressWrap) progressWrap.style.display = 'block';
    if (resultEl) resultEl.style.display = 'none';
    if (progressBar) progressBar.style.width = '0%';
    if (progressLabel) progressLabel.textContent = 'Iniciando download...';

    // Escuta progresso via IPC
    if (_coversProgressUnsubscribe) _coversProgressUnsubscribe();
    _coversProgressUnsubscribe = window.sagileExtensions.onCoversProgress(({ current, total, title }) => {
        if (progressCount) progressCount.textContent = `${current}/${total}`;
        if (progressLabel) progressLabel.textContent = `Baixando capas... (${current}/${total})`;
        if (progressBar) progressBar.style.width = total > 0 ? `${Math.round((current / total) * 100)}%` : '0%';
        if (currentGame) currentGame.textContent = title || '';
    });

    try {
        const r = await window.sagileExtensions.downloadCovers({ platform, onlyMissing });

        if (_coversProgressUnsubscribe) { _coversProgressUnsubscribe(); _coversProgressUnsubscribe = null; }

        if (progressBar) progressBar.style.width = '100%';
        if (progressLabel) progressLabel.textContent = 'Download de capas concluído';
        if (currentGame) currentGame.textContent = '';

        if (resultEl) {
            if (r.ok) {
                resultEl.style.display = 'block';
                resultEl.style.background = 'rgba(0,255,136,0.08)';
                resultEl.style.border = '1px solid rgba(0,255,136,0.3)';
                resultEl.style.color = '#00ff88';
                resultEl.innerHTML = `✅ Download concluído — <strong>${r.downloaded}</strong> baixada(s), <strong>${r.skipped}</strong> ignorada(s), <strong>${r.failed}</strong> não encontrada(s).`;
            } else {
                resultEl.style.display = 'block';
                resultEl.style.background = 'rgba(255,0,110,0.08)';
                resultEl.style.border = '1px solid rgba(255,0,110,0.3)';
                resultEl.style.color = '#ff6e9c';
                resultEl.textContent = '❌ Erro: ' + (r.error || 'Falha desconhecida.');
            }
        }

        // Atualiza a biblioteca na tela
        if (r.ok && r.downloaded > 0) {
            renderHomeLibrary();
            updateCarousel();
            showToast(`${r.downloaded} capa(s) baixada(s)`, 'success');
        }

        onCoversPlatformChange();
    } catch (err) {
        if (resultEl) {
            resultEl.style.display = 'block';
            resultEl.style.background = 'rgba(255,0,110,0.08)';
            resultEl.style.border = '1px solid rgba(255,0,110,0.3)';
            resultEl.style.color = '#ff6e9c';
            resultEl.textContent = '❌ Erro: ' + err.message;
        }
    } finally {
        _coversDownloading = false;
        if (btn) { btn.disabled = false; btn.textContent = '⬇ Baixar capas'; }
    }
}

// ===================== AUTO-UPDATER =====================
let _updaterUnsubscribe = null;

function openAtualizacoesModal() {
    openModal('atualizacoesModal');
    _initUpdaterModal();
}

function closeAtualizacoesModal() {
    closeModal('atualizacoesModal');
    if (_updaterUnsubscribe) { _updaterUnsubscribe(); _updaterUnsubscribe = null; }
}

function _initUpdaterModal() {
    // Mostra versão atual
    if (window.sagileExtensions) {
        window.sagileExtensions.getAppVersion().then(r => {
            const el = document.getElementById('updaterCurrentVersion');
            if (el) el.textContent = r.ok ? `v${r.version}` : 'desconhecida';
        }).catch(() => {});
    }

    // Escuta eventos do updater
    if (_updaterUnsubscribe) _updaterUnsubscribe();
    if (window.sagileExtensions && window.sagileExtensions.onUpdaterStatus) {
        _updaterUnsubscribe = window.sagileExtensions.onUpdaterStatus(_onUpdaterEvent);
    }
}

function _onUpdaterEvent(data) {
    const icon    = document.getElementById('updaterIcon');
    const status  = document.getElementById('updaterStatus');
    const sub     = document.getElementById('updaterSub');
    const progWrap = document.getElementById('updaterProgressWrap');
    const progBar  = document.getElementById('updaterProgressBar');
    const progLabel = document.getElementById('updaterProgressLabel');
    const checkBtn    = document.getElementById('updaterCheckBtn');
    const downloadBtn = document.getElementById('updaterDownloadBtn');
    const installBtn  = document.getElementById('updaterInstallBtn');

    const hide = (el) => { if (el) el.style.display = 'none'; };
    const show = (el, display = 'inline-block') => { if (el) el.style.display = display; };

    switch (data.event) {
        case 'checking':
            if (icon) icon.textContent = '🔍';
            if (status) status.textContent = 'Verificando atualizações...';
            if (sub) sub.innerHTML = '';
            hide(progWrap);
            hide(downloadBtn);
            hide(installBtn);
            if (checkBtn) checkBtn.disabled = true;
            break;

        case 'available':
            if (icon) icon.textContent = '🆕';
            if (status) status.textContent = `Nova versão disponível: v${data.version}`;
            if (sub) sub.textContent = 'Clique em "Baixar atualização" para continuar.';
            hide(progWrap);
            hide(checkBtn);
            show(downloadBtn);
            hide(installBtn);
            showToast(`Nova versão v${data.version} disponível!`, 'info', 6000);
            break;

        case 'not-available':
            if (icon) icon.textContent = '✅';
            if (status) status.textContent = 'Você já está na versão mais recente!';
            if (sub) sub.textContent = '';
            hide(progWrap);
            hide(downloadBtn);
            hide(installBtn);
            if (checkBtn) { checkBtn.disabled = false; checkBtn.textContent = '🔍 Verificar novamente'; }
            break;

        case 'progress':
            if (icon) icon.textContent = '⬇️';
            if (status) status.textContent = 'Baixando atualização...';
            show(progWrap, 'block');
            if (progBar) progBar.style.width = `${data.percent}%`;
            if (progLabel) {
                const mb = (v) => (v / 1024 / 1024).toFixed(1);
                const speed = data.bytesPerSecond > 0 ? ` — ${(data.bytesPerSecond / 1024).toFixed(0)} KB/s` : '';
                progLabel.textContent = `${mb(data.transferred)} MB / ${mb(data.total)} MB${speed} (${data.percent}%)`;
            }
            hide(downloadBtn);
            hide(installBtn);
            break;

        case 'downloaded':
            if (icon) icon.textContent = '✅';
            if (status) status.textContent = `v${data.version} pronta para instalar!`;
            if (sub) sub.textContent = 'Clique em "Instalar e reiniciar" para aplicar a atualização.';
            hide(progWrap);
            hide(checkBtn);
            hide(downloadBtn);
            show(installBtn);
            showToast('Atualização baixada! Clique em instalar.', 'success', 6000);
            break;

        case 'error':
            if (icon) icon.textContent = '❌';
            if (status) status.textContent = 'Erro ao verificar atualizações';
            if (sub) sub.textContent = data.message || '';
            hide(progWrap);
            hide(downloadBtn);
            hide(installBtn);
            if (checkBtn) { checkBtn.disabled = false; checkBtn.textContent = '🔍 Tentar novamente'; }
            break;
    }
}

async function checkForUpdates() {
    if (!window.sagileExtensions) return;
    const btn = document.getElementById('updaterCheckBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Verificando...'; }

    const r = await window.sagileExtensions.checkForUpdates().catch(() => ({ ok: false, error: 'Falha na conexão.' }));

    if (r.dev) {
        const icon   = document.getElementById('updaterIcon');
        const status = document.getElementById('updaterStatus');
        const sub    = document.getElementById('updaterSub');
        if (icon) icon.textContent = '🛠️';
        if (status) status.textContent = 'Modo desenvolvimento';
        if (sub) sub.textContent = 'Auto-update só funciona no executável compilado.';
        if (btn) { btn.disabled = false; btn.textContent = '🔍 Verificar novamente'; }
        return;
    }

    if (!r.ok) {
        _onUpdaterEvent({ event: 'error', message: r.error });
    }
    // Se ok, os eventos do autoUpdater chegam via onUpdaterStatus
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

// Escuta notificação automática de update disponível (vinda do check ao iniciar)
document.addEventListener('DOMContentLoaded', () => {
    if (window.sagileExtensions && window.sagileExtensions.onUpdaterStatus) {
        window.sagileExtensions.onUpdaterStatus((data) => {
            if (data.event === 'available') {
                showToast(`🆕 Nova versão v${data.version} disponível! Vá em Ferramentas → Atualizações.`, 'info', 8000);
            }
        });
    }
});
