// ---------- Модуль встроенных аудио- и видеозвонков (WebRTC + Socket.io) ----------
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const CallState = {
  activeCallId: null,
  title: '',
  mode: 'video',
  roomId: null,
  meetingId: null,
  localStream: null,
  screenStream: null,
  audioEnabled: true,
  videoEnabled: false,
  screenEnabled: false,
  startedAt: null,
  timerInterval: null,
  ringInterval: null,
  pendingIncoming: null,
  // peerId -> { userId, name, avatar_url, position, audio, video, screen, pc, stream, pendingCandidates }
  peers: new Map(),
  // roomId -> call summary
  activeRoomCalls: new Map(),
};

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return pad2(m) + ':' + pad2(s);
}

function stopRingtone() {
  if (CallState.ringInterval) {
    clearInterval(CallState.ringInterval);
    CallState.ringInterval = null;
  }
}

function playRingChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    [587.33, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      gain.gain.value = 0.05;
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.15);
    });
  } catch (e) {}
}

async function acquireLocalMedia(mode) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast('Браузер без доступа к камере/микрофону — вход в режиме слушателя');
    return { stream: new MediaStream(), audio: false, video: false };
  }

  if (mode === 'video') {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      return { stream: s, audio: true, video: true };
    } catch (err) {}
  }

  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    if (mode === 'video') toast('Камера недоступна — подключён только микрофон');
    return { stream: s, audio: true, video: false };
  } catch (err) {
    toast('Микрофон недоступен — подключён режим прослушивания');
    return { stream: new MediaStream(), audio: false, video: false };
  }
}

function updateCallButtonsUI() {
  const micBtn = $('btn-call-mic');
  const camBtn = $('btn-call-cam');
  const scrBtn = $('btn-call-screen');

  micBtn.textContent = CallState.audioEnabled ? 'Микрофон вкл' : 'Микрофон выкл';
  micBtn.className = 'call-ctrl-btn ' + (CallState.audioEnabled ? 'active' : 'muted');

  camBtn.textContent = CallState.videoEnabled ? 'Камера вкл' : 'Камера выкл';
  camBtn.className = 'call-ctrl-btn ' + (CallState.videoEnabled ? 'active' : '');

  scrBtn.textContent = CallState.screenEnabled ? 'Остановить экран' : 'Экран';
  scrBtn.className = 'call-ctrl-btn ' + (CallState.screenEnabled ? 'active' : '');
}

function renderCallTiles() {
  const grid = $('call-tiles-grid');
  if (!grid || !CallState.activeCallId) return;
  grid.textContent = '';

  // Плитка текущего пользователя
  grid.appendChild(
    buildTileNode({
      userId: App.me ? App.me.id : 0,
      name: (App.me ? App.me.name : 'Вы') + ' (Вы)',
      avatar_url: App.me ? App.me.avatar_url : null,
      audio: CallState.audioEnabled,
      video: CallState.videoEnabled || CallState.screenEnabled,
      stream: CallState.screenStream || CallState.localStream,
      muted: true,
    })
  );

  // Плитки собеседников
  CallState.peers.forEach((peer) => {
    grid.appendChild(
      buildTileNode({
        userId: peer.userId,
        name: peer.name,
        avatar_url: peer.avatar_url,
        audio: peer.audio,
        video: peer.video || peer.screen,
        stream: peer.stream,
        muted: false,
      })
    );
  });
}

function buildTileNode({ userId, name, avatar_url, audio, video, stream, muted }) {
  const tile = el('div', 'call-tile');
  tile.dataset.callUser = String(userId);

  const hasLiveVideo =
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled) && video;
  const hasLiveAudio = stream && stream.getAudioTracks().length > 0;

  if (hasLiveVideo) {
    const vid = document.createElement('video');
    vid.autoplay = true;
    vid.playsInline = true;
    vid.muted = Boolean(muted);
    vid.srcObject = stream;
    tile.appendChild(vid);
  } else {
    const fb = el('div', 'call-tile-fallback');
    fb.appendChild(createAvatar({ name, avatar_url, is_online: true, presence_status: 'on_call' }, 'lg', true));
    if (hasLiveAudio && !muted) {
      const aud = document.createElement('audio');
      aud.autoplay = true;
      aud.srcObject = stream;
      fb.appendChild(aud);
    }
    tile.appendChild(fb);
  }

  const footer = el('div', 'call-tile-footer');
  footer.appendChild(el('span', 'call-tile-name', name));
  const flags = [];
  flags.push(audio ? 'Микр. вкл' : 'Микр. выкл');
  if (video) flags.push('Видео');
  footer.appendChild(el('span', 'call-tile-flags', flags.join(' · ')));
  tile.appendChild(footer);
  return tile;
}

function createPeerConnection(peerUserId, sendOfferNow) {
  const peer = CallState.peers.get(Number(peerUserId));
  if (!peer) return null;
  if (peer.pc) return peer.pc;

  const pc = new RTCPeerConnection(RTC_CONFIG);
  peer.pc = pc;
  peer.pendingCandidates = peer.pendingCandidates || [];

  const activeVideoTrack =
    (CallState.screenStream && CallState.screenStream.getVideoTracks()[0]) ||
    (CallState.localStream && CallState.localStream.getVideoTracks()[0]) ||
    null;
  const activeAudioTrack = (CallState.localStream && CallState.localStream.getAudioTracks()[0]) || null;

  if (activeAudioTrack) pc.addTrack(activeAudioTrack, CallState.localStream);
  if (activeVideoTrack) pc.addTrack(activeVideoTrack, CallState.screenStream || CallState.localStream);

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      socket.emit('call:signal', {
        callId: CallState.activeCallId,
        toUserId: Number(peerUserId),
        candidate: e.candidate,
      });
    }
  };

  pc.ontrack = (e) => {
    if (!peer.stream) peer.stream = new MediaStream();
    if (e.streams && e.streams[0]) {
      peer.stream = e.streams[0];
    } else if (!peer.stream.getTracks().includes(e.track)) {
      peer.stream.addTrack(e.track);
    }
    renderCallTiles();
  };

  if (sendOfferNow) {
    negotiateWithPeer(peerUserId).catch(() => {});
  }

  return pc;
}

async function negotiateWithPeer(peerUserId) {
  const peer = CallState.peers.get(Number(peerUserId));
  if (!peer || !peer.pc || !CallState.activeCallId) return;
  const offer = await peer.pc.createOffer({
    offerToReceiveAudio: true,
    offerToReceiveVideo: true,
  });
  await peer.pc.setLocalDescription(offer);
  socket.emit('call:signal', {
    callId: CallState.activeCallId,
    toUserId: Number(peerUserId),
    description: peer.pc.localDescription,
  });
}

async function startOrJoinCall({ callId, title, mode = 'video', roomId = null, meetingId = null, targetUserIds = [], ring = false }) {
  if (!App.me) return;
  if (CallState.activeCallId === callId) {
    $('call-stage-modal').classList.remove('hidden');
    $('call-mini-bar').classList.add('hidden');
    return;
  }
  if (CallState.activeCallId) {
    await leaveCurrentCall();
  }

  const media = await acquireLocalMedia(mode);
  CallState.activeCallId = callId;
  CallState.title = title || 'Корпоративный звонок';
  CallState.mode = mode;
  CallState.roomId = roomId ? Number(roomId) : null;
  CallState.meetingId = meetingId ? Number(meetingId) : null;
  CallState.localStream = media.stream;
  CallState.screenStream = null;
  CallState.audioEnabled = media.audio;
  CallState.videoEnabled = media.video;
  CallState.screenEnabled = false;
  CallState.peers.clear();

  $('call-stage-title').textContent = CallState.title;
  $('call-mini-title').textContent = CallState.title;
  $('call-stage-modal').classList.remove('hidden');
  $('call-mini-bar').classList.add('hidden');
  updateCallButtonsUI();

  CallState.startedAt = Date.now();
  clearInterval(CallState.timerInterval);
  const updateTimer = () => {
    const sec = Math.floor((Date.now() - CallState.startedAt) / 1000);
    const tStr = formatDuration(sec);
    $('call-stage-meta').textContent = `${tStr} · Статус: Занят · на звонке`;
    $('call-mini-time').textContent = tStr;
  };
  updateTimer();
  CallState.timerInterval = setInterval(updateTimer, 1000);

  socket.emit(
    'call:join',
    {
      callId,
      title: CallState.title,
      mode,
      roomId: CallState.roomId,
      meetingId: CallState.meetingId,
      targetUserIds,
      ring,
    },
    (res) => {
      if (!res || res.error) {
        toast((res && res.error) || 'Не удалось начать звонок', 'error');
        cleanupLocalCallUI();
        return;
      }

      socket.emit('call:media-state', {
        callId,
        audio: CallState.audioEnabled,
        video: CallState.videoEnabled,
        screen: false,
      });

      (res.peers || []).forEach((p) => {
        CallState.peers.set(Number(p.userId), {
          ...p,
          pc: null,
          stream: null,
          pendingCandidates: [],
        });
        createPeerConnection(p.userId, true);
      });

      renderCallTiles();
    }
  );
}

function cleanupLocalCallUI() {
  clearInterval(CallState.timerInterval);
  CallState.timerInterval = null;
  CallState.activeCallId = null;
  CallState.startedAt = null;

  if (CallState.localStream) {
    CallState.localStream.getTracks().forEach((t) => t.stop());
    CallState.localStream = null;
  }
  if (CallState.screenStream) {
    CallState.screenStream.getTracks().forEach((t) => t.stop());
    CallState.screenStream = null;
  }
  CallState.peers.forEach((p) => {
    if (p.pc) {
      try {
        p.pc.close();
      } catch (e) {}
    }
  });
  CallState.peers.clear();

  $('call-stage-modal').classList.add('hidden');
  $('call-mini-bar').classList.add('hidden');
  $('call-tiles-grid').textContent = '';
}

async function leaveCurrentCall() {
  const id = CallState.activeCallId;
  cleanupLocalCallUI();
  if (id && socket.connected) {
    await new Promise((resolve) => {
      socket.emit('call:leave', { callId: id }, () => resolve());
      setTimeout(resolve, 400);
    });
  }
}

// ---------- Кнопки управления звонком ----------
$('btn-call-end').addEventListener('click', leaveCurrentCall);
$('btn-call-mini-end').addEventListener('click', leaveCurrentCall);

$('btn-call-minimize').addEventListener('click', () => {
  $('call-stage-modal').classList.add('hidden');
  $('call-mini-bar').classList.remove('hidden');
});

$('btn-call-expand').addEventListener('click', () => {
  $('call-mini-bar').classList.add('hidden');
  $('call-stage-modal').classList.remove('hidden');
});

$('btn-call-mic').addEventListener('click', async () => {
  if (!CallState.activeCallId) return;
  let track = CallState.localStream && CallState.localStream.getAudioTracks()[0];
  if (!track && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      track = s.getAudioTracks()[0];
      if (!CallState.localStream) CallState.localStream = new MediaStream();
      CallState.localStream.addTrack(track);
      CallState.peers.forEach((peer, pid) => {
        if (peer.pc) {
          peer.pc.addTrack(track, CallState.localStream);
          negotiateWithPeer(pid).catch(() => {});
        }
      });
      CallState.audioEnabled = true;
    } catch (e) {
      return toast('Не удалось включить микрофон', 'error');
    }
  } else if (track) {
    CallState.audioEnabled = !CallState.audioEnabled;
    track.enabled = CallState.audioEnabled;
  } else {
    return toast('Микрофон недоступен на этом устройстве', 'error');
  }

  updateCallButtonsUI();
  renderCallTiles();
  socket.emit('call:media-state', {
    callId: CallState.activeCallId,
    audio: CallState.audioEnabled,
    video: CallState.videoEnabled,
    screen: CallState.screenEnabled,
  });
});

$('btn-call-cam').addEventListener('click', async () => {
  if (!CallState.activeCallId) return;
  let track = CallState.localStream && CallState.localStream.getVideoTracks()[0];
  if (!track && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true });
      track = s.getVideoTracks()[0];
      if (!CallState.localStream) CallState.localStream = new MediaStream();
      CallState.localStream.addTrack(track);
      CallState.peers.forEach((peer, pid) => {
        if (!peer.pc) return;
        const sender = peer.pc.getSenders().find((snd) => snd.track && snd.track.kind === 'video');
        if (sender && !CallState.screenEnabled) sender.replaceTrack(track);
        else {
          peer.pc.addTrack(track, CallState.localStream);
          negotiateWithPeer(pid).catch(() => {});
        }
      });
      CallState.videoEnabled = true;
    } catch (e) {
      return toast('Камера недоступна', 'error');
    }
  } else if (track) {
    CallState.videoEnabled = !CallState.videoEnabled;
    track.enabled = CallState.videoEnabled;
  } else {
    return toast('Камера недоступна на этом устройстве', 'error');
  }

  updateCallButtonsUI();
  renderCallTiles();
  socket.emit('call:media-state', {
    callId: CallState.activeCallId,
    audio: CallState.audioEnabled,
    video: CallState.videoEnabled,
    screen: CallState.screenEnabled,
  });
});

$('btn-call-screen').addEventListener('click', async () => {
  if (!CallState.activeCallId) return;
  if (CallState.screenEnabled) {
    stopScreenShare();
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    return toast('Демонстрация экрана не поддерживается браузером', 'error');
  }
  try {
    const scr = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const scrTrack = scr.getVideoTracks()[0];
    CallState.screenStream = scr;
    CallState.screenEnabled = true;

    scrTrack.onended = () => stopScreenShare();

    CallState.peers.forEach((peer, pid) => {
      if (!peer.pc) return;
      const sender = peer.pc.getSenders().find((snd) => snd.track && snd.track.kind === 'video');
      if (sender) {
        sender.replaceTrack(scrTrack);
      } else {
        peer.pc.addTrack(scrTrack, scr);
        negotiateWithPeer(pid).catch(() => {});
      }
    });

    updateCallButtonsUI();
    renderCallTiles();
    socket.emit('call:media-state', {
      callId: CallState.activeCallId,
      audio: CallState.audioEnabled,
      video: CallState.videoEnabled,
      screen: true,
    });
  } catch (e) {}
});

function stopScreenShare() {
  if (CallState.screenStream) {
    CallState.screenStream.getTracks().forEach((t) => t.stop());
    CallState.screenStream = null;
  }
  CallState.screenEnabled = false;

  const camTrack = CallState.localStream && CallState.localStream.getVideoTracks()[0];
  CallState.peers.forEach((peer) => {
    if (!peer.pc) return;
    const sender = peer.pc.getSenders().find((snd) => snd.track && snd.track.kind === 'video');
    if (sender) sender.replaceTrack(camTrack && CallState.videoEnabled ? camTrack : null);
  });

  updateCallButtonsUI();
  renderCallTiles();
  if (CallState.activeCallId) {
    socket.emit('call:media-state', {
      callId: CallState.activeCallId,
      audio: CallState.audioEnabled,
      video: CallState.videoEnabled,
      screen: false,
    });
  }
}

// ---------- Входящие звонки ----------
function hideIncomingCallModal() {
  stopRingtone();
  CallState.pendingIncoming = null;
  $('incoming-call-modal').classList.add('hidden');
}

$('btn-inc-decline').addEventListener('click', () => {
  const inc = CallState.pendingIncoming;
  hideIncomingCallModal();
  if (inc) {
    socket.emit('call:decline', { callId: inc.callId, fromUserId: inc.fromUser && inc.fromUser.id });
  }
});

$('btn-inc-accept-audio').addEventListener('click', () => {
  const inc = CallState.pendingIncoming;
  hideIncomingCallModal();
  if (inc) {
    startOrJoinCall({
      callId: inc.callId,
      title: inc.title,
      mode: 'audio',
      roomId: inc.roomId,
      meetingId: inc.meetingId,
    });
  }
});

$('btn-inc-accept-video').addEventListener('click', () => {
  const inc = CallState.pendingIncoming;
  hideIncomingCallModal();
  if (inc) {
    startOrJoinCall({
      callId: inc.callId,
      title: inc.title,
      mode: 'video',
      roomId: inc.roomId,
      meetingId: inc.meetingId,
    });
  }
});

// ---------- Баннер активного созвона в шапке комнаты ----------
function updateRoomCallBanner() {
  const banner = $('room-call-banner');
  if (!banner) return;
  if (!App.currentRoomId) {
    banner.classList.add('hidden');
    return;
  }
  const active = CallState.activeRoomCalls.get(Number(App.currentRoomId));
  if (!active || !active.participants || !active.participants.length || CallState.activeCallId === active.callId) {
    banner.classList.add('hidden');
    return;
  }
  const names = active.participants.map((p) => p.name.split(' ')[0]).slice(0, 3).join(', ');
  $('room-call-banner-text').textContent = `Идёт созвон (${active.participants.length} уч.): ${names}`;
  banner.classList.remove('hidden');
}

$('btn-join-room-call').addEventListener('click', () => {
  if (!App.currentRoomId) return;
  const active = CallState.activeRoomCalls.get(Number(App.currentRoomId));
  if (!active) return;
  startOrJoinCall({
    callId: active.callId,
    title: active.title,
    mode: active.mode || 'video',
    roomId: App.currentRoomId,
  });
});

// ---------- События Socket.io для WebRTC и статусов ----------
socket.on('call:incoming', (data) => {
  if (!App.me || CallState.activeCallId === data.callId) return;
  CallState.pendingIncoming = data;

  const avSlot = $('inc-call-avatar');
  avSlot.textContent = '';
  avSlot.appendChild(createAvatar({ ...(data.fromUser || {}), is_online: true, presence_status: 'on_call' }, 'lg', true));

  $('inc-call-title').textContent = data.title || 'Входящий звонок';
  const caller = data.fromUser ? data.fromUser.name : 'Сотрудник';
  const kind = data.mode === 'audio' ? 'Аудиозвонок' : 'Видеозвонок';
  $('inc-call-sub').textContent = `${caller} приглашает вас в ${kind.toLowerCase()} в приложении`;
  $('incoming-call-modal').classList.remove('hidden');

  playRingChime();
  stopRingtone();
  CallState.ringInterval = setInterval(playRingChime, 2600);

  notifyDesktop(`Входящий звонок: ${caller}`, data.title || kind, () => {
    window.focus();
  });
});

socket.on('call:peer-joined', ({ callId, participant }) => {
  if (callId !== CallState.activeCallId || !participant) return;
  const pid = Number(participant.userId);
  if (!CallState.peers.has(pid)) {
    CallState.peers.set(pid, {
      ...participant,
      pc: null,
      stream: null,
      pendingCandidates: [],
    });
    createPeerConnection(pid, false);
    renderCallTiles();
    toast(`${participant.name} подключился к звонку`);
  }
});

socket.on('call:peer-left', ({ callId, userId }) => {
  if (callId !== CallState.activeCallId) return;
  const pid = Number(userId);
  const peer = CallState.peers.get(pid);
  if (peer) {
    if (peer.pc) {
      try {
        peer.pc.close();
      } catch (e) {}
    }
    CallState.peers.delete(pid);
    renderCallTiles();
    toast(`${peer.name} вышел из звонка`);
  }
});

socket.on('call:peer-media', ({ callId, userId, audio, video, screen }) => {
  if (callId !== CallState.activeCallId) return;
  const peer = CallState.peers.get(Number(userId));
  if (!peer) return;
  peer.audio = audio;
  peer.video = video;
  peer.screen = screen;
  renderCallTiles();
});

socket.on('call:signal', async ({ callId, fromUserId, description, candidate }) => {
  if (callId !== CallState.activeCallId) return;
  const pid = Number(fromUserId);
  let peer = CallState.peers.get(pid);
  if (!peer) {
    const u = App.users.find((x) => Number(x.id) === pid) || { id: pid, name: 'Сотрудник' };
    peer = { userId: pid, name: u.name, avatar_url: u.avatar_url, audio: true, video: true, screen: false, pc: null, stream: null, pendingCandidates: [] };
    CallState.peers.set(pid, peer);
    renderCallTiles();
  }

  const pc = createPeerConnection(pid, false);
  if (!pc) return;

  try {
    if (description) {
      await pc.setRemoteDescription(new RTCSessionDescription(description));
      while (peer.pendingCandidates && peer.pendingCandidates.length) {
        const cand = peer.pendingCandidates.shift();
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      if (description.type === 'offer') {
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        socket.emit('call:signal', {
          callId,
          toUserId: pid,
          description: pc.localDescription,
        });
      }
    } else if (candidate) {
      if (pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        peer.pendingCandidates.push(candidate);
      }
    }
  } catch (err) {}
});

socket.on('call:declined', ({ name }) => {
  toast(`${name || 'Сотрудник'} отклонил звонок`);
});

socket.on('call:room-state', (summary) => {
  if (!summary || !summary.roomId) return;
  const rid = Number(summary.roomId);
  if (summary.participants && summary.participants.length > 0) {
    CallState.activeRoomCalls.set(rid, summary);
  } else {
    CallState.activeRoomCalls.delete(rid);
  }
  updateRoomCallBanner();
});

socket.on('connect', () => {
  socket.emit('call:active-rooms', (list) => {
    CallState.activeRoomCalls.clear();
    if (Array.isArray(list)) {
      list.forEach((s) => {
        if (s.roomId && s.participants && s.participants.length) {
          CallState.activeRoomCalls.set(Number(s.roomId), s);
        }
      });
    }
    updateRoomCallBanner();
  });
});

App.onLogout.push(() => {
  hideIncomingCallModal();
  cleanupLocalCallUI();
  CallState.activeRoomCalls.clear();
  updateRoomCallBanner();
});
