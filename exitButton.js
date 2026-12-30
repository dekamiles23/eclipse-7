(() => {
  const button = document.getElementById('exitGameButton');
  const sessionId = new URLSearchParams(window.location.search).get('sessionId');
  let pending = false;

  button.addEventListener('click', async () => {
    if (pending || !sessionId) return;
    pending = true;
    button.disabled = true;
    try {
      const result = await window.gameExit.requestExit(sessionId);
      if (!result?.ok && !result?.canceled) {
        window.alert(result?.error || 'Não foi possível sair do jogo.');
      }
    } catch (error) {
      window.alert(error.message || 'Não foi possível sair do jogo.');
    } finally {
      pending = false;
      button.disabled = false;
    }
  });
})();
