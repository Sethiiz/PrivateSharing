window.TDG = window.TDG || {};

TDG.chatUi = (() => {
  const chatMessages = document.getElementById('chatMessages');
  const chatInput = document.getElementById('chatInput');

  const CHAT_HISTORY_LIMIT = 300; // evita o DOM crescer sem fim numa sala aberta por muito tempo

  function renderChatMessage(msg) {
    const wrap = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'chatMsgMeta';
    const time = new Date(msg.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    meta.textContent = `${msg.name} · ${time}`;
    const bubble = document.createElement('div');
    bubble.className = 'chatMsgBubble' + (msg.from === TDG.signaling.myId() ? ' me' : '');
    bubble.textContent = msg.text;
    wrap.append(meta, bubble);
    chatMessages.appendChild(wrap);
    while (chatMessages.childElementCount > CHAT_HISTORY_LIMIT) chatMessages.firstElementChild.remove();
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  chatInput.onkeydown = (e) => {
    if (e.key !== 'Enter') return;
    const text = chatInput.value.trim();
    if (!text) return;
    TDG.signaling.sendChat(text);
    chatInput.value = '';
  };

  TDG.signaling.on('chat', renderChatMessage);
})();
