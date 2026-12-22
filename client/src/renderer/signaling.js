window.TDG = window.TDG || {};

TDG.signaling = (() => {
  let ws;
  let myId = null;
  let currentRoomId = null;
  let currentPassword = null;
  let hasConnectedBefore = false;
  let heartbeatTimer = null;
  let pongTimer = null;
  const listeners = new Map();

  const PING_INTERVAL_MS = 25000;
  const PONG_TIMEOUT_MS = 10000;

  function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: 'ping' }));
      pongTimer = setTimeout(() => {
        if (ws) ws.close();
      }, PONG_TIMEOUT_MS);
    }, PING_INTERVAL_MS);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (pongTimer) clearTimeout(pongTimer);
    heartbeatTimer = null;
    pongTimer = null;
  }

  function on(type, cb) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(cb);
  }

  function emit(type, payload) {
    for (const cb of listeners.get(type) || []) cb(payload);
  }

  function send(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  }

  function sendBinary(buffer) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(buffer);
  }

  function connect() {
    if (ws) {
      ws.onclose = null;
      ws.close();
    }
    ws = new WebSocket(TDG.settings.getSignalUrl());
    emit('connecting');

    ws.onopen = () => {
      startHeartbeat();
      emit('connected');
      if (hasConnectedBefore) emit('reconnected');
      hasConnectedBefore = true;
      if (currentRoomId) send({ type: 'join-room', roomId: currentRoomId, name: myName, password: currentPassword });
    };

    ws.onmessage = (event) => {
      // O relay de Activity manda chunks de mídia como frames binários —
      // esse cliente (app Electron transmitindo) nunca é espectador de
      // Activity, então não espera receber nenhum; ignora em vez de
      // quebrar o JSON.parse.
      if (typeof event.data !== 'string') return;
      const msg = JSON.parse(event.data);
      if (msg.type === 'pong') {
        if (pongTimer) clearTimeout(pongTimer);
        pongTimer = null;
        return;
      }
      if (msg.type === 'welcome') {
        myId = msg.id;
        emit('welcome', msg);
      } else if (msg.type === 'joined') {
        currentRoomId = msg.roomId;
        emit('joined', msg);
      } else if (msg.type === 'join-error') {
        emit('join-error', msg);
      } else if (msg.type === 'room-list') {
        emit('room-list', msg);
      } else if (msg.type === 'presence') {
        emit('presence', msg);
      } else if (msg.type === 'chat') {
        emit('chat', msg);
      } else if (msg.type === 'signal') {
        emit('signal', msg);
      }
    };

    ws.onclose = () => {
      stopHeartbeat();
      emit('disconnected');
      setTimeout(connect, 2000);
    };
    ws.onerror = () => ws.close();
  }

  let myName = localStorage.getItem('name') || `Amigo${Math.floor(Math.random() * 1000)}`;

  return {
    connect,
    send,
    sendBinary,
    on,
    myId: () => myId,
    myName: () => myName,
    setMyName: (name) => {
      myName = name;
      localStorage.setItem('name', myName);
    },
    joinRoom(roomId, password) {
      currentPassword = password || null;
      send({ type: 'join-room', roomId, name: myName, password: currentPassword });
    },
    leaveRoom() {
      currentRoomId = null;
      currentPassword = null;
      send({ type: 'leave-room' });
    },
    setName(name) {
      TDG.signaling.setMyName(name);
      send({ type: 'set-name', name });
    },
    sendChat(text) {
      send({ type: 'chat', text });
    },
  };
})();
