window.TDG = window.TDG || {};

// Codifica a tela (e o áudio) com WebCodecs e manda pro servidor de
// sinalização só enquanto existir pelo menos um espectador assistindo pela
// Discord Activity — pra quem só usa o app normal (WebRTC), isso nunca liga.
TDG.activityRelay = (() => {
  const VIDEO_BITRATE = 1_200_000;
  const AUDIO_BITRATE = 64_000;
  const TARGET_FPS = 15;
  // Reconexões da Activity (ex.: soluço no túnel) derrubam o espectador por
  // um instante e ele volta na sequência — sem essa tolerância, cada soluço
  // religava o encoder do zero.
  const STOP_GRACE_MS = 4000;

  let active = false;
  let sharing = false;
  let watcherCount = 0;
  let stopTimer = null;

  let videoEncoder = null;
  let audioEncoder = null;
  let videoReader = null;
  let audioReader = null;
  let videoLoopStopped = true;
  let audioLoopStopped = true;

  function sendChunk(kind, chunk, config) {
    const buf = new Uint8Array(chunk.byteLength);
    chunk.copyTo(buf);
    TDG.signaling.send({
      type: 'media-chunk-meta',
      kind,
      chunkType: chunk.type,
      timestamp: chunk.timestamp,
      duration: chunk.duration || 0,
      config,
    });
    TDG.signaling.sendBinary(buf.buffer);
  }

  async function runVideoLoop(track) {
    const processor = new MediaStreamTrackProcessor({ track });
    videoReader = processor.readable.getReader();
    const settings = track.getSettings();
    const width = settings.width || 1280;
    const height = settings.height || 720;

    videoEncoder = new VideoEncoder({
      output: (chunk) => sendChunk('video', chunk, { codec: 'vp8', codedWidth: width, codedHeight: height }),
      error: (e) => console.error('[activityRelay] erro no VideoEncoder:', e.name, e.message),
    });
    videoEncoder.configure({ codec: 'vp8', width, height, bitrate: VIDEO_BITRATE, framerate: TARGET_FPS });

    videoLoopStopped = false;
    let frameCount = 0;
    const minFrameIntervalUs = (1_000_000 / TARGET_FPS) * 0.9;
    let lastEncodedTs = -Infinity;

    while (!videoLoopStopped) {
      let result;
      try {
        result = await videoReader.read();
      } catch {
        break;
      }
      if (result.done) break;
      const frame = result.value;
      if (frame.timestamp - lastEncodedTs < minFrameIntervalUs || videoEncoder.encodeQueueSize > 2) {
        frame.close();
        continue;
      }
      lastEncodedTs = frame.timestamp;
      videoEncoder.encode(frame, { keyFrame: frameCount % 60 === 0 });
      frameCount++;
      frame.close();
    }
  }

  async function runAudioLoop(track) {
    const processor = new MediaStreamTrackProcessor({ track });
    audioReader = processor.readable.getReader();
    const settings = track.getSettings();
    const sampleRate = settings.sampleRate || 48000;
    const numberOfChannels = settings.channelCount || 2;

    audioEncoder = new AudioEncoder({
      output: (chunk) => sendChunk('audio', chunk, { codec: 'opus', sampleRate, numberOfChannels }),
      error: (e) => console.error('[activityRelay] erro no AudioEncoder:', e),
    });
    audioEncoder.configure({ codec: 'opus', sampleRate, numberOfChannels, bitrate: AUDIO_BITRATE });

    audioLoopStopped = false;
    while (!audioLoopStopped) {
      let result;
      try {
        result = await audioReader.read();
      } catch {
        break;
      }
      if (result.done) break;
      const data = result.value;
      if (audioEncoder.encodeQueueSize <= 4) audioEncoder.encode(data);
      data.close();
    }
  }

  function startPipeline() {
    if (active) return;
    const stream = TDG.webrtc.getLocalStream();
    if (!stream) return;
    active = true;
    console.log('[activityRelay] ligando encoder pra espectador(es) da Activity.');

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) runVideoLoop(videoTrack).catch((e) => console.error('[activityRelay] loop de vídeo caiu:', e));

    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) runAudioLoop(audioTrack).catch((e) => console.error('[activityRelay] loop de áudio caiu:', e));
  }

  function stopPipeline() {
    if (!active) return;
    active = false;
    console.log('[activityRelay] desligando encoder (sem espectadores de Activity).');

    videoLoopStopped = true;
    audioLoopStopped = true;
    if (videoReader) videoReader.cancel().catch(() => {});
    if (audioReader) audioReader.cancel().catch(() => {});
    if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
    if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    videoReader = null;
    audioReader = null;
    videoEncoder = null;
    audioEncoder = null;
  }

  function cancelScheduledStop() {
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
  }

  function scheduleStop() {
    if (stopTimer) return;
    stopTimer = setTimeout(() => {
      stopTimer = null;
      stopPipeline();
    }, STOP_GRACE_MS);
  }

  function evaluate() {
    if (sharing && watcherCount > 0) {
      cancelScheduledStop();
      startPipeline();
    } else {
      scheduleStop();
    }
  }

  TDG.webrtc.on('sharing-started', () => {
    sharing = true;
    evaluate();
  });
  TDG.webrtc.on('sharing-stopped', () => {
    sharing = false;
    // Compartilhamento parou de propósito — desliga na hora, sem tolerância.
    cancelScheduledStop();
    stopPipeline();
  });
  TDG.signaling.on('presence', (msg) => {
    watcherCount = msg.activityWatcherCount || 0;
    evaluate();
  });

  return {
    getWatcherCount: () => watcherCount,
    isActive: () => active,
  };
})();
