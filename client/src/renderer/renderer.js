const { signaling, webrtc, settings, theme, audioMixer: appAudioMixer, configPanel, mosaicPanel, peersPanel } = TDG;

function syncAppIcon(themeId) {
  if (window.appIcon) window.appIcon.set(themeId === 'halloween' ? 'halloween' : themeId === 'christmas' ? 'christmas' : 'default');
}

theme.apply(settings.getTheme());
syncAppIcon(settings.getTheme());

const ICON_LOCK_CLOSED = '<svg width="13" height="13" viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"></rect><path d="M5.5 7V5a2.5 2.5 0 015 0v2" fill="none" stroke="currentColor" stroke-width="1.3"></path></svg>';
const ICON_LOCK_OPEN = '<svg width="13" height="13" viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"></rect><path d="M5.5 7V5a2.5 2.5 0 014.7-1.2" fill="none" stroke="currentColor" stroke-width="1.3"></path></svg>';

// ---------- elementos ----------

const lobbyScreen = document.getElementById('lobbyScreen');
const roomScreen = document.getElementById('roomScreen');

const lobbyNameInput = document.getElementById('lobbyNameInput');
const roomCodeInput = document.getElementById('roomCodeInput');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const createRoomBtn = document.getElementById('createRoomBtn');
const roomListEl = document.getElementById('roomList');
const signalDot = document.getElementById('signalDot');
const signalStatusText = document.getElementById('signalStatusText');
const signalUrlLabel = document.getElementById('signalUrlLabel');

const createDialog = document.getElementById('createDialog');
const generatedCodeEl = document.getElementById('generatedCode');
const regenCodeBtn = document.getElementById('regenCodeBtn');
const radioSemSenha = document.getElementById('radioSemSenha');
const radioComSenha = document.getElementById('radioComSenha');
const createPasswordField = document.getElementById('createPasswordField');
const roomPasswordInput = document.getElementById('roomPasswordInput');
const cancelCreateBtn = document.getElementById('cancelCreateBtn');
const confirmCreateBtn = document.getElementById('confirmCreateBtn');

const passwordDialog = document.getElementById('passwordDialog');
const joinPasswordInput = document.getElementById('joinPasswordInput');
const passwordError = document.getElementById('passwordError');
const cancelPasswordBtn = document.getElementById('cancelPasswordBtn');
const confirmPasswordBtn = document.getElementById('confirmPasswordBtn');

const railTelas = document.getElementById('railTelas');
const openConfigBtn = document.getElementById('openConfigBtn');
const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');

const roomCodeText = document.getElementById('roomCodeText');
const copyCodeBtn = document.getElementById('copyCodeBtn');
const streamsTag = document.getElementById('streamsTag');
const shareBtn = document.getElementById('shareBtn');
const leaveRoomBtn = document.getElementById('leaveRoomBtn');

const emptyView = document.getElementById('emptyView');
const emptyTitle = document.getElementById('emptyTitle');
const emptySubtitle = document.getElementById('emptySubtitle');
const emptyShareBtn = document.getElementById('emptyShareBtn');
const emptyRoomCode = document.getElementById('emptyRoomCode');

const errorView = document.getElementById('errorView');
const errorText = document.getElementById('errorText');
const retryNowBtn = document.getElementById('retryNowBtn');

const mosaicView = document.getElementById('mosaicView');

const sharingBanner = document.getElementById('sharingBanner');
const sharingMeta = document.getElementById('sharingMeta');
const audioMixerBtn = document.getElementById('audioMixerBtn');
const switchScreenBtn = document.getElementById('switchScreenBtn');
const stopShareBtn = document.getElementById('stopShareBtn');

const audioMixerDialog = document.getElementById('audioMixerDialog');
const audioMixerGrid = document.getElementById('audioMixerGrid');
const audioMixerEmpty = document.getElementById('audioMixerEmpty');
const closeAudioMixerBtn = document.getElementById('closeAudioMixerBtn');

const statSignal = document.getElementById('statSignal');

// ---------- estado ----------

let peers = [];
let pendingJoin = null;
let lastRoomList = [];

lobbyNameInput.value = signaling.myName();
signalUrlLabel.textContent = settings.getSignalUrl();

// ---------- lobby ----------

function randomRoomCode() {
  return Math.random().toString(36).slice(2, 8);
}

function currentName() {
  return lobbyNameInput.value.trim() || signaling.myName();
}

function showLobby() {
  webrtc.reset();
  mosaicPanel.reset();
  peersPanel.reset();
  configPanel.closePanel();
  roomScreen.hidden = true;
  lobbyScreen.hidden = false;
}

function showRoom(roomId) {
  roomCodeText.textContent = roomId;
  emptyRoomCode.textContent = roomId;
  lobbyScreen.hidden = true;
  roomScreen.hidden = false;
  render();
}

function attemptJoin(roomId, hasPassword) {
  signaling.setMyName(currentName());
  pendingJoin = { roomId };
  if (hasPassword) {
    passwordError.hidden = true;
    joinPasswordInput.value = '';
    showDialog(passwordDialog);
  } else {
    signaling.joinRoom(roomId);
  }
}

joinRoomBtn.onclick = () => {
  const roomId = roomCodeInput.value.trim();
  if (!roomId) return;
  const known = lastRoomList.find((r) => r.id === roomId.toLowerCase());
  attemptJoin(roomId, known ? known.hasPassword : false);
};

function renderRoomList(rooms) {
  lastRoomList = rooms;
  roomListEl.innerHTML = '';
  for (const r of rooms) {
    const row = document.createElement('div');
    row.className = 'roomRow';

    const lock = document.createElement('span');
    lock.className = 'roomLock' + (r.hasPassword ? ' locked' : '');
    lock.title = r.hasPassword ? 'Sala com senha' : 'Sala aberta';
    lock.innerHTML = r.hasPassword ? ICON_LOCK_CLOSED : ICON_LOCK_OPEN;

    const code = document.createElement('span');
    code.className = 'mono accent roomCode';
    code.textContent = r.id;

    const meta = document.createElement('span');
    meta.className = 'text-muted roomMeta';
    meta.textContent = `${r.count} online · ${r.hasPassword ? 'pede senha' : 'aberta'}`;

    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost roomEnterBtn';
    btn.textContent = 'Entrar';
    btn.onclick = () => attemptJoin(r.id, r.hasPassword);

    row.append(lock, code, meta, btn);
    roomListEl.appendChild(row);
  }
}

// ---------- diálogos ----------

function showDialog(el) {
  el.hidden = false;
}
function hideDialog(el) {
  el.hidden = true;
}

createRoomBtn.onclick = () => {
  generatedCodeEl.textContent = randomRoomCode();
  radioSemSenha.checked = true;
  createPasswordField.hidden = true;
  roomPasswordInput.value = '';
  showDialog(createDialog);
};
regenCodeBtn.onclick = () => {
  generatedCodeEl.textContent = randomRoomCode();
};
radioSemSenha.onchange = () => (createPasswordField.hidden = true);
radioComSenha.onchange = () => (createPasswordField.hidden = false);
cancelCreateBtn.onclick = () => hideDialog(createDialog);
confirmCreateBtn.onclick = () => {
  signaling.setMyName(currentName());
  const roomId = generatedCodeEl.textContent;
  pendingJoin = { roomId };
  signaling.joinRoom(roomId, radioComSenha.checked ? roomPasswordInput.value : undefined);
};

cancelPasswordBtn.onclick = () => {
  pendingJoin = null;
  hideDialog(passwordDialog);
};
confirmPasswordBtn.onclick = () => {
  if (!pendingJoin) return;
  signaling.joinRoom(pendingJoin.roomId, joinPasswordInput.value);
};

// ---------- sala: cabeçalho ----------

leaveRoomBtn.onclick = () => {
  signaling.leaveRoom();
  showLobby();
};

copyCodeBtn.onclick = () => {
  navigator.clipboard.writeText(roomCodeText.textContent).then(() => {
    const original = copyCodeBtn.textContent;
    copyCodeBtn.textContent = 'Copiado!';
    setTimeout(() => (copyCodeBtn.textContent = original), 1200);
  });
};

// ---------- compartilhar ----------

async function doStartSharing() {
  try {
    await webrtc.startSharing();
  } catch (err) {
    console.error('Não foi possível iniciar o compartilhamento:', err);
  }
  render();
}

emptyShareBtn.onclick = doStartSharing;
stopShareBtn.onclick = () => {
  webrtc.stopSharing();
  render();
};
switchScreenBtn.onclick = async () => {
  try {
    await webrtc.switchScreen();
  } catch (err) {
    console.error('Não foi possível trocar de tela:', err);
  }
};

function initialLetter(name) {
  return (name || '?').charAt(0).toUpperCase();
}

// ---------- áudio por app ----------

async function renderAudioMixerGrid() {
  const sessions = await appAudioMixer.refreshSessions();
  audioMixerGrid.innerHTML = '';
  audioMixerEmpty.hidden = sessions.length > 0;

  for (const s of sessions) {
    const cell = document.createElement('button');
    cell.className = 'audioMixerCell' + (appAudioMixer.isBlocked(s.pid) ? ' blocked' : '');
    cell.title = s.name;

    if (s.icon) {
      const img = document.createElement('img');
      img.src = s.icon;
      cell.appendChild(img);
    } else {
      const fallback = document.createElement('span');
      fallback.className = 'audioMixerCellFallback';
      fallback.textContent = initialLetter(s.name);
      cell.appendChild(fallback);
    }

    const label = document.createElement('span');
    label.textContent = s.name;
    cell.appendChild(label);

    cell.onclick = () => {
      appAudioMixer.toggleBlocked(s.pid);
      cell.classList.toggle('blocked', appAudioMixer.isBlocked(s.pid));
    };

    audioMixerGrid.appendChild(cell);
  }
}

audioMixerBtn.onclick = () => {
  showDialog(audioMixerDialog);
  renderAudioMixerGrid();
};
closeAudioMixerBtn.onclick = () => hideDialog(audioMixerDialog);

webrtc.on('sharing-started', () => render());
webrtc.on('sharing-stopped', () => render());
webrtc.on('watcher-count', () => render());

// ---------- assistir / pessoas ----------

mosaicPanel.on(() => render());
peersPanel.on(() => render());

retryNowBtn.onclick = () => mosaicPanel.retryReconnecting();

function peerName(id) {
  const p = peers.find((x) => x.id === id);
  return p ? p.name : 'alguém';
}

// ---------- rail ----------

railTelas.onclick = () => {
  configPanel.closePanel();
  railTelas.classList.add('active');
};

// ---------- sidebar recolhível ----------

function applySidebarCollapsed(collapsed) {
  roomScreen.classList.toggle('sidebar-collapsed', collapsed);
  sidebarToggleBtn.title = collapsed ? 'Expandir painel' : 'Recolher painel';
}
applySidebarCollapsed(settings.getSidebarCollapsed());
sidebarToggleBtn.onclick = () => {
  const collapsed = !roomScreen.classList.contains('sidebar-collapsed');
  applySidebarCollapsed(collapsed);
  settings.setSidebarCollapsed(collapsed);
};

// ---------- reconciliação de tela ----------

function render() {
  const reconnectState = mosaicPanel.getReconnectState();
  const showError = !!reconnectState;
  errorView.hidden = !showError;
  if (showError) {
    const { id, attempt } = reconnectState;
    errorText.textContent =
      attempt === 'gave-up'
        ? `Não foi possível reconectar com ${peerName(id)}.`
        : `A conexão direta com ${peerName(id)} caiu. Tentando de novo — tentativa ${attempt} de 5.`;
  }

  const tileCount = mosaicPanel.getTileCount();
  const showEmpty = !showError && tileCount === 0;
  emptyView.hidden = !showEmpty;
  if (showEmpty) {
    const someoneElseBroadcasting = peers.some((p) => p.broadcasting && p.id !== signaling.myId());
    if (someoneElseBroadcasting) {
      emptyTitle.textContent = 'Ninguém sendo assistido';
      emptySubtitle.textContent = 'Tem gente compartilhando na sala — clique no ícone de olho ao lado do nome, na lista à direita, pra assistir.';
    } else {
      emptyTitle.textContent = 'Ninguém está compartilhando';
      emptySubtitle.textContent = 'Assim que alguém da sala começar, você pode escolher assistir. Você também pode começar a compartilhar.';
    }
  }

  const showMosaic = !showError && tileCount > 0;
  mosaicPanel.render(peers);
  mosaicView.hidden = !showMosaic;

  streamsTag.textContent = tileCount === 0 ? 'nenhuma tela ativa' : tileCount === 1 ? '1 tela ativa' : `${tileCount} telas ativas`;

  shareBtn.textContent = webrtc.isSharing() ? 'Parar de compartilhar' : 'Compartilhar minha tela';
  shareBtn.onclick = () => (webrtc.isSharing() ? (webrtc.stopSharing(), render()) : doStartSharing());

  sharingBanner.hidden = !webrtc.isSharing();
  if (webrtc.isSharing()) {
    const n = webrtc.getWatcherCount();
    sharingMeta.textContent = `${n} ${n === 1 ? 'pessoa assistindo' : 'pessoas assistindo'}`;
  }

  peersPanel.render(peers);
}

// ---------- sinalização ----------

function setSignalStatus(text, connected) {
  signalStatusText.textContent = text;
  signalDot.classList.toggle('on', connected);
  statSignal.textContent = connected ? 'conectada' : text;
}

signaling.on('connecting', () => setSignalStatus('Conectando…', false));
signaling.on('connected', () => setSignalStatus('Sinalização conectada', true));
signaling.on('disconnected', () => setSignalStatus('Sinalização caiu — reconectando…', false));

signaling.on('reconnected', () => {
  webrtc.resyncConnections();
  mosaicPanel.clearReconnecting();
  render();
});

signaling.on('joined', ({ roomId }) => {
  pendingJoin = null;
  hideDialog(createDialog);
  hideDialog(passwordDialog);
  showRoom(roomId);
  // Reconectou compartilhando: o entry novo no servidor veio com broadcasting: false.
  if (webrtc.isSharing()) signaling.send({ type: 'start-share' });
});

signaling.on('join-error', () => {
  if (!pendingJoin) return;
  passwordError.hidden = false;
  showDialog(passwordDialog);
});

signaling.on('room-list', ({ rooms }) => renderRoomList(rooms));

signaling.on('presence', ({ clients }) => {
  peers = clients;
  render();
});

signaling.on('signal', ({ from, data }) => {
  webrtc.handleSignal(from, data);
});

signaling.connect();
