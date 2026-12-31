window.TDG = window.TDG || {};

// Lista de pessoas na sala, o controle de quem você está assistindo
// (webrtc.watchAll) e os banners de "fulano está transmitindo".
TDG.peersPanel = (() => {
  const { signaling, webrtc, settings } = TDG;

  const peopleHeading = document.getElementById('peopleHeading');
  const peersEl = document.getElementById('peers');
  const broadcastBanners = document.getElementById('broadcastBanners');

  const ICON_EYE_OPEN = '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M1 8s2.5-4.5 7-4.5S15 8 15 8s-2.5 4.5-7 4.5S1 8 1 8z" fill="none" stroke="currentColor" stroke-width="1.2"></path><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.2"></circle></svg>';
  const ICON_EYE_CLOSED = '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M2 2l12 12M4.3 4.6C2.6 5.7 1 8 1 8s2.5 4.5 7 4.5c1.4 0 2.6-.4 3.6-1M9.9 9.9A2 2 0 016.1 6.1M7 3.6c.3 0 .6-.1 1-.1 4.5 0 7 4.5 7 4.5s-.6 1.1-1.7 2.2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"></path></svg>';

  const includedWatch = new Set(); // broadcasterId que o usuário escolheu assistir
  const dismissedBroadcasts = new Set(); // broadcasterId dispensado enquanto essa transmissão durar
  const activeBanners = new Map(); // broadcasterId -> elemento do banner de "está transmitindo"
  let knownBroadcasting = new Set(); // broadcasterId que já estava transmitindo na última presence
  let lastPeers = [];

  const listeners = new Set();
  function emitChange() {
    for (const cb of listeners) cb();
  }

  function initialLetter(name) {
    return (name || '?').charAt(0).toUpperCase();
  }

  // No tema de Natal, troca a inicial do nome pela foto do Cue Natalino —
  // mesma ideia do ícone do app no Halloween, mas pro avatar de cada pessoa.
  function fillAvatar(el, name) {
    if (settings.getTheme() === 'christmas') {
      el.textContent = '';
      el.classList.add('peerAvatarPhoto');
      el.style.backgroundImage = "url('../static/images/cue-natalino-full.png')";
    } else {
      el.classList.remove('peerAvatarPhoto');
      el.style.backgroundImage = '';
      el.textContent = initialLetter(name);
    }
  }

  function refreshWatch(peers) {
    const activeBroadcastIds = new Set(peers.filter((p) => p.broadcasting && p.id !== signaling.myId()).map((p) => p.id));
    for (const id of [...includedWatch]) if (!activeBroadcastIds.has(id)) includedWatch.delete(id);
    const desired = [...activeBroadcastIds].filter((id) => includedWatch.has(id));
    webrtc.watchAll(desired);
  }

  function toggleWatch(id) {
    if (includedWatch.has(id)) includedWatch.delete(id);
    else includedWatch.add(id);
    removeBroadcastBanner(id);
    refreshWatch(lastPeers);
    emitChange();
  }

  function renderPeers(peers) {
    peopleHeading.textContent = `Na sala · ${peers.length}`;
    peersEl.innerHTML = '';
    for (const p of peers) {
      const isMe = p.id === signaling.myId();
      const row = document.createElement('div');
      row.className = 'peerRow' + (isMe ? ' me' : '');

      const avatar = document.createElement('span');
      avatar.className = 'peerAvatar' + (isMe ? ' accent' : '');
      fillAvatar(avatar, p.name);

      const name = document.createElement('span');
      name.className = 'peerName';
      name.textContent = p.name;

      const status = document.createElement('span');
      status.className = 'peerStatus';
      status.textContent = isMe ? (webrtc.isSharing() ? 'você · transmitindo' : 'você') : p.broadcasting ? 'transmitindo' : '';

      const trailing = document.createElement('div');
      trailing.className = 'peerTrailing';
      if (!isMe && p.broadcasting) {
        const watching = includedWatch.has(p.id);
        const eyeBtn = document.createElement('button');
        eyeBtn.className = 'peerIconBtn' + (watching ? '' : ' off');
        eyeBtn.title = watching ? 'Parar de assistir' : 'Assistir';
        eyeBtn.innerHTML = watching ? ICON_EYE_OPEN : ICON_EYE_CLOSED;
        eyeBtn.onclick = () => toggleWatch(p.id);
        trailing.appendChild(eyeBtn);
      }
      trailing.appendChild(status);

      row.append(avatar, name, trailing);
      peersEl.appendChild(row);
    }
  }

  function showBroadcastBanner(id, clientsList) {
    if (includedWatch.has(id) || dismissedBroadcasts.has(id) || activeBanners.has(id)) return;
    const p = clientsList.find((c) => c.id === id);
    const name = p ? p.name : 'alguém';

    const el = document.createElement('div');
    el.className = 'broadcastBanner';

    const avatar = document.createElement('span');
    avatar.className = 'peerAvatar';
    fillAvatar(avatar, name);

    const text = document.createElement('span');
    text.className = 'broadcastBannerText';
    text.textContent = `${name} está transmitindo`;

    const actions = document.createElement('div');
    actions.className = 'broadcastBannerActions';

    const eyeBtn = document.createElement('button');
    eyeBtn.className = 'btn btn-secondary btn-icon';
    eyeBtn.title = 'Assistir';
    eyeBtn.innerHTML = ICON_EYE_CLOSED;
    eyeBtn.onclick = () => toggleWatch(id);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-secondary btn-icon';
    closeBtn.title = 'Dispensar';
    closeBtn.textContent = '×';
    closeBtn.onclick = () => {
      dismissedBroadcasts.add(id);
      removeBroadcastBanner(id);
    };

    actions.append(eyeBtn, closeBtn);
    el.append(avatar, text, actions);
    broadcastBanners.appendChild(el);
    activeBanners.set(id, el);
  }

  function removeBroadcastBanner(id) {
    const el = activeBanners.get(id);
    if (el) {
      el.remove();
      activeBanners.delete(id);
    }
  }

  return {
    on: (cb) => listeners.add(cb),
    render(peers) {
      lastPeers = peers;
      const nowBroadcasting = new Set(peers.filter((p) => p.broadcasting && p.id !== signaling.myId()).map((p) => p.id));
      for (const id of nowBroadcasting) {
        if (!knownBroadcasting.has(id)) showBroadcastBanner(id, peers);
      }
      for (const id of knownBroadcasting) {
        if (!nowBroadcasting.has(id)) {
          removeBroadcastBanner(id);
          dismissedBroadcasts.delete(id);
        }
      }
      knownBroadcasting = nowBroadcasting;

      renderPeers(peers);
      refreshWatch(peers);
    },
    reset() {
      includedWatch.clear();
    },
    rerender() {
      renderPeers(lastPeers);
    },
  };
})();
