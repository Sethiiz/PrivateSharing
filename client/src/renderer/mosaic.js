window.TDG = window.TDG || {};

// Mosaico de telas (quem compartilha a tela + quem você está assistindo) e as
// estatísticas de conexão da barra lateral.
TDG.mosaicPanel = (() => {
  const { webrtc } = TDG;

  const mosaicView = document.getElementById('mosaicView');
  const statRoute = document.getElementById('statRoute');
  const statPing = document.getElementById('statPing');
  const statLoss = document.getElementById('statLoss');

  const ICON_FULLSCREEN = '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M2 6V2h4M14 10v4h-4M14 6V2h-4M2 10v4h4" fill="none" stroke="currentColor" stroke-width="1.3"></path></svg>';
  const ICON_VOLUME_ON = '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M2 6v4h3l4 3V3L5 6H2z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"></path><path d="M11 5.5a4 4 0 010 5" fill="none" stroke="currentColor" stroke-width="1.3"></path></svg>';
  const ICON_VOLUME_OFF = '<svg width="14" height="14" viewBox="0 0 16 16"><path d="M2 6v4h3l4 3V3L5 6H2z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"></path><path d="M10.5 6.5l3 3M13.5 6.5l-3 3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"></path></svg>';

  const remoteStreams = new Map(); // broadcasterId -> MediaStream
  const tileEls = new Map(); // 'self' | broadcasterId -> { el, videoEl }
  const reconnecting = new Map(); // broadcasterId -> attempt (number) | 'gave-up'
  const statsByPeer = new Map(); // peerId -> stats
  const mutedTiles = new Set(); // broadcasterId com áudio desligado no mosaico

  const listeners = new Set();
  function emitChange() {
    for (const cb of listeners) cb();
  }

  function peerName(peers, id) {
    const p = peers.find((x) => x.id === id);
    return p ? p.name : 'alguém';
  }

  function tileBasis(count) {
    if (count <= 1) return '78%';
    const columns = Math.ceil(Math.sqrt(count));
    const gapPx = 12;
    const compensate = (gapPx * (columns - 1)) / columns;
    return `calc(${100 / columns}% - ${compensate}px)`;
  }

  function renderMosaic(peers) {
    const activeIds = [];
    if (webrtc.isSharing()) activeIds.push('self');
    for (const id of remoteStreams.keys()) activeIds.push(id);

    for (const id of [...tileEls.keys()]) {
      if (!activeIds.includes(id)) {
        tileEls.get(id).el.remove();
        tileEls.delete(id);
      }
    }

    const basis = tileBasis(activeIds.length);

    for (const id of activeIds) {
      let entry = tileEls.get(id);
      if (!entry) {
        const el = document.createElement('div');
        el.className = 'tile live';
        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = id === 'self' || mutedTiles.has(id);
        const badge = document.createElement('div');
        badge.className = 'tileBadge';
        badge.innerHTML = '<span class="liveDot"></span><span class="tileBadgeName"></span><span class="tileMeta"></span>';
        const actions = document.createElement('div');
        actions.className = 'tileActions';
        if (id !== 'self') {
          const muteBtn = document.createElement('button');
          muteBtn.className = 'btn btn-secondary btn-icon';
          const syncMuteIcon = () => {
            muteBtn.title = video.muted ? 'Ativar áudio' : 'Silenciar';
            muteBtn.innerHTML = video.muted ? ICON_VOLUME_OFF : ICON_VOLUME_ON;
          };
          syncMuteIcon();
          muteBtn.onclick = () => {
            video.muted = !video.muted;
            if (video.muted) mutedTiles.add(id);
            else mutedTiles.delete(id);
            syncMuteIcon();
          };
          actions.appendChild(muteBtn);
        }
        const fsBtn = document.createElement('button');
        fsBtn.className = 'btn btn-secondary btn-icon';
        fsBtn.title = 'Tela cheia';
        fsBtn.innerHTML = ICON_FULLSCREEN;
        fsBtn.onclick = () => video.requestFullscreen();
        actions.appendChild(fsBtn);
        el.append(video, badge, actions);
        mosaicView.appendChild(el);
        entry = { el, videoEl: video, badgeName: badge.querySelector('.tileBadgeName'), badgeMeta: badge.querySelector('.tileMeta') };
        tileEls.set(id, entry);
      }
      entry.el.style.flexBasis = basis;
      entry.el.style.maxWidth = basis;

      const stream = id === 'self' ? webrtc.getLocalStream() : remoteStreams.get(id);
      if (stream && entry.videoEl.srcObject !== stream) entry.videoEl.srcObject = stream;

      entry.badgeName.textContent = id === 'self' ? 'Você' : peerName(peers, id);
      const s = statsByPeer.get(id);
      entry.badgeMeta.textContent = s ? statsMetaText(s) : '';
    }
  }

  function statsMetaText(s) {
    const fps = s.fps != null ? `${Math.round(s.fps)} fps` : '';
    const kbps = s.kbps != null ? (s.kbps >= 1000 ? `${(s.kbps / 1000).toFixed(1)} Mbps` : `${s.kbps} kbps`) : '';
    return [fps, kbps].filter(Boolean).join(' · ');
  }

  function updateSidebarStats() {
    let s = null;
    for (const id of remoteStreams.keys()) {
      if (statsByPeer.has(id)) {
        s = statsByPeer.get(id);
        break;
      }
    }
    if (!s) {
      for (const v of statsByPeer.values()) {
        if (v.role === 'broadcast') {
          s = v;
          break;
        }
      }
    }
    statRoute.textContent = s ? (s.route === 'turn' ? 'via TURN' : 'P2P direto') : '—';
    statPing.textContent = s && s.rttMs != null ? `${s.rttMs} ms` : '—';
    statLoss.textContent = s && s.lossPct != null ? `${s.lossPct}%` : '—';
  }

  webrtc.on('watch-track', ({ broadcasterId, stream }) => {
    remoteStreams.set(broadcasterId, stream);
    emitChange();
  });
  webrtc.on('watch-stopped', ({ broadcasterId }) => {
    remoteStreams.delete(broadcasterId);
    reconnecting.delete(broadcasterId);
    statsByPeer.delete(broadcasterId);
    mutedTiles.delete(broadcasterId);
    emitChange();
  });
  webrtc.on('watch-reconnecting', ({ broadcasterId, attempt }) => {
    reconnecting.set(broadcasterId, attempt);
    emitChange();
  });
  webrtc.on('watch-recovered', ({ broadcasterId }) => {
    reconnecting.delete(broadcasterId);
    emitChange();
  });
  webrtc.on('watch-gave-up', ({ broadcasterId }) => {
    reconnecting.set(broadcasterId, 'gave-up');
    emitChange();
  });
  webrtc.on('stats', (s) => {
    statsByPeer.set(s.peerId, s);
    const entry = tileEls.get(s.peerId);
    if (entry) entry.badgeMeta.textContent = statsMetaText(s);
    updateSidebarStats();
  });

  return {
    on: (cb) => listeners.add(cb),
    render(peers) {
      renderMosaic(peers);
      updateSidebarStats();
    },
    getTileCount: () => (webrtc.isSharing() ? 1 : 0) + remoteStreams.size,
    getReconnectState() {
      const [id] = reconnecting.keys();
      if (id === undefined) return null;
      return { id, attempt: reconnecting.get(id) };
    },
    retryReconnecting() {
      const [broadcasterId] = reconnecting.keys();
      if (broadcasterId) webrtc.retryNow(broadcasterId);
    },
    clearReconnecting: () => reconnecting.clear(),
    reset() {
      remoteStreams.clear();
      tileEls.clear();
      reconnecting.clear();
      statsByPeer.clear();
      mutedTiles.clear();
    },
  };
})();
