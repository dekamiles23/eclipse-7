let socialTab = 'online';
let socialData = null;
let chatFriend = null;
let socialBusy = false;
let socialRequestBusy = false;
let chatSnapshot = '';

const socialElement = id => document.getElementById(id);
const socialVisible = id => socialElement(id)?.style.display === 'flex';
async function testSocialConnection() {
    const label = socialElement('socialConnectionResult');
    label.textContent = 'Conectando…';
    try {
        const result = await window.sagileExtensions.checkSupabaseConnection();
        label.textContent = result.ok ? 'Supabase respondeu.' : result.error;
    } catch (_) { label.textContent = 'Não foi possível conectar ao Supabase.'; }
}
function socialNotice(message, error = false) {
    if (typeof showToast === 'function') showToast(message, error ? 'error' : 'success');
}
async function socialCall(method, ...args) {
    const encryptedSession = localStorage.getItem('eclipse7_supabase_session');

    if (!encryptedSession) {
        throw new Error('Entre na sua conta online para usar os amigos.');
    }

    const result = await window.sagileExtensions[method](encryptedSession, ...args);

    if (!result?.ok) {
        throw new Error(result?.error || 'Não foi possível carregar amigos.');
    }

    return result.data;
}
function socialText(tag, text, className = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = className;
    return el;
}
function socialButton(label, action) {
    const button = socialText('button', label, 'social-action');
    button.type = 'button';
    button.onclick = action;
    return button;
}
function openFriendsModal() {
    openModal('friendsModal');
    switchFriendsTab('online');
    refreshSocial();
}
function closeFriendsModal() { closeModal('friendsModal'); }
function openOnlineProfilePreview() {
    closeModal('friendsModal');
    openModal('onlineProfilePreview');
}
function closeOnlineProfilePreview() {
    closeModal('onlineProfilePreview');
    openFriendsModal();
}
function switchFriendsTab(tab) {
    socialTab = tab;
    document.querySelectorAll('[data-friend-tab]').forEach(el => el.classList.toggle('active', el.dataset.friendTab === tab));
    renderFriends();
}
function renderFriends() {
    if (!socialData) return;
    socialElement('userFriendCode').textContent = socialData.self.code || 'Sincronizando...';
    const rows = socialElement('friendRows');
    rows.replaceChildren();
    const items = socialTab === 'requests' ? socialData.requests : socialData.friends.filter(p => socialTab === 'all' || p.online);
    const incoming = socialData.requests.filter(r => !r.outgoing).length;
    const tab = document.querySelector('[data-friend-tab="requests"]');
    if (tab) tab.textContent = incoming ? `Solicitações (${incoming})` : 'Solicitações';
    socialElement('friendsCount').textContent = items.length
        ? `${items.length} ${socialTab === 'requests' ? 'solicitação(ões)' : 'amigo(s)'}`
        : socialTab === 'requests' ? 'Nenhuma solicitação pendente.' : socialTab === 'online' ? 'Nenhum amigo online.' : 'Nenhum amigo adicionado.';
    for (const item of items) {
        const person = socialTab === 'requests' ? item.person : item;
        const row = socialText('div', '', 'social-row');
        const info = socialText('div', '', 'social-person');
        const presenceClass = person.presence
            ? `social-${person.presence}`
            : person.online ? 'social-online' : 'social-offline';
        info.append(socialText('strong', person.name), socialText('small', socialTab === 'requests'
            ? (item.outgoing ? 'Enviada · aguardando' : 'Solicitação recebida') : person.status, presenceClass));
        row.append(info);
        if (socialTab === 'requests' && !item.outgoing) {
            row.append(socialButton('Aceitar', () => respondFriend(item.id, true)), socialButton('Recusar', () => respondFriend(item.id, false)));
        } else if (socialTab !== 'requests') {
            row.append(socialButton('Conversar', () => openFriendChat(person.id)));
        }
        rows.append(row);
    }
}

async function addFriendByCode() {
    const input = socialElement('friendCodeInput');
    const friendCode = input.value.trim();

    if (!friendCode || socialRequestBusy) return;
    socialRequestBusy = true;

    console.log('[Eclipse-7 Social] Enviando solicitação de amizade...', {
        friendCode,
        timestamp: new Date().toISOString()
    });

    try {
        const result = await socialCall('socialRequest', friendCode);

        console.log('[Eclipse-7 Social] Solicitação enviada com sucesso!', {
            friendCode,
            result,
            timestamp: new Date().toISOString()
        });

        input.value = '';
        socialNotice('Solicitação enviada.');
        await refreshSocial();

    } catch (err) {
        console.error('[Eclipse-7 Social] Falha ao enviar solicitação:', {
            friendCode,
            error: err.message,
            timestamp: new Date().toISOString()
        });

        socialNotice(err.message, true);
    } finally {
        socialRequestBusy = false;
    }
}
async function respondFriend(id, accept) {
    try {
        await socialCall('socialRespond', id, accept);
        await refreshSocial();
    } catch (err) { socialNotice(err.message, true); }
}
async function copyFriendCode() {
    try {
        if (!socialData) return;
        const code = socialData.self.code;
        if (!code) {
            socialNotice('Seu código ainda está sendo sincronizado.', true);
            return;
        }
        await navigator.clipboard.writeText(code);
        socialNotice('Código copiado.');
    } catch (_) { socialNotice('Não foi possível copiar o código.', true); }
}
function openFriendChat(id = null) {
    closeModal('friendsModal');
    openModal('friendChatModal');
    chatFriend = id;
    chatSnapshot = '';
    socialElement('chatInput').value = '';
    socialElement('chatMessages').replaceChildren();
    refreshSocial();
}
function closeFriendChat() {
    closeModal('friendChatModal');
    chatFriend = null;
    chatSnapshot = '';
    openFriendsModal();
}
function renderChatFriends() {
    const list = socialElement('chatFriends');
    list.replaceChildren();
    if (!socialData.friends.length) list.append(socialText('p', 'Nenhum amigo adicionado.'));
    for (const p of socialData.friends) {
        const button = socialButton(`${p.name} · ${p.status}`, () => {
            chatFriend = p.id; chatSnapshot = '';
            socialElement('chatMessages').replaceChildren();
            renderChatFriends();
            loadChat();
        });
        if (p.id === chatFriend) button.classList.add('active');
        list.append(button);
    }
    const friend = socialData.friends.find(p => p.id === chatFriend);
    socialElement('chatHeading').textContent = friend ? `${friend.name} · ${friend.status}` : 'Selecione um amigo';
    socialElement('chatInput').disabled = !friend;
    socialElement('chatSend').disabled = !friend;
}
async function loadChat() {
    const id = chatFriend;
    if (!id) return;
    const messages = await socialCall('socialMessages', id);
    if (id !== chatFriend || !socialVisible('friendChatModal')) return;
    const snapshot = JSON.stringify(messages);
    if (snapshot === chatSnapshot) return;
    chatSnapshot = snapshot;
    const box = socialElement('chatMessages');
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.replaceChildren();
    for (const m of messages) {
        const bubble = socialText('div', '', 'social-message' + (m.from === socialData.self.id ? ' mine' : ''));
        bubble.append(socialText('span', m.body), socialText('small', new Date(m.time).toLocaleString()));
        box.append(bubble);
    }
    if (nearBottom || messages.length < 2) box.scrollTop = box.scrollHeight;
}
async function sendFriendMessage(event) {
    event.preventDefault();
    const input = socialElement('chatInput');
    const id = chatFriend, body = input.value.trim();
    if (!id || !body) return;
    try {
        await socialCall('socialSend', id, body);
        if (chatFriend === id && input.value.trim() === body) input.value = '';
        await loadChat();
    } catch (err) { socialNotice(err.message, true); }
}
async function refreshSocial() {
    if (socialBusy) return;
    socialBusy = true;
    try {
        const data = await socialCall('socialState');
        if (socialData && socialData.self.id !== data.self.id) {
            chatFriend = null; chatSnapshot = '';
            socialElement('chatMessages').replaceChildren();
        }
        socialData = data;
        const badge = socialElement('friendRequestBadge');
        const count = data.requests.filter(r => !r.outgoing).length;
        if (badge) { badge.hidden = !count; badge.textContent = String(count); }
        if (socialVisible('friendsModal')) renderFriends();
        if (socialVisible('friendChatModal')) { renderChatFriends(); await loadChat(); }
    } catch (err) { socialNotice(err.message, true); }
    finally { socialBusy = false; }
}
setInterval(refreshSocial, 5000);
refreshSocial();
