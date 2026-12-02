const { pool } = require('../db');

function setupCalls(io) {
  // На старте сервера сбрасываем подвисшие статусы "на звонке"
  pool
    .query("UPDATE users SET presence_status = 'available', status_text = NULL WHERE presence_status = 'on_call'")
    .catch(() => {});

  // callId -> { id, title, mode, roomId, meetingId, participants: Map<userId, participant> }
  const activeCalls = new Map();
  // userId -> { presence_status, status_text }
  const savedStatuses = new Map();

  function serializeCall(call) {
    return {
      callId: call.id,
      title: call.title,
      mode: call.mode,
      roomId: call.roomId || null,
      meetingId: call.meetingId || null,
      participants: [...call.participants.values()].map((p) => ({
        userId: p.userId,
        name: p.name,
        avatar_url: p.avatar_url || null,
        position: p.position || null,
        audio: p.audio,
        video: p.video,
        screen: p.screen,
      })),
    };
  }

  function isUserInAnyCall(userId) {
    for (const call of activeCalls.values()) {
      if (call.participants.has(Number(userId))) return true;
    }
    return false;
  }

  async function enterOnCallStatus(userId) {
    const uid = Number(userId);
    try {
      const r = await pool.query(
        'SELECT id, email, name, avatar_url, department, position, about, presence_status, status_text FROM users WHERE id = $1',
        [uid]
      );
      const cur = r.rows[0];
      if (cur && !savedStatuses.has(uid)) {
        savedStatuses.set(uid, {
          presence_status: cur.presence_status === 'on_call' ? 'available' : (cur.presence_status || 'available'),
          status_text: cur.status_text === 'На звонке' ? null : (cur.status_text || null),
        });
      }

      await pool.query(
        'UPDATE users SET presence_status = $1, status_text = $2 WHERE id = $3',
        ['on_call', 'На звонке', uid]
      );

      io.emit('profile-updated', {
        userId: uid,
        presence_status: 'on_call',
        status_text: 'На звонке',
      });
    } catch (err) {
      console.error('Ошибка переключения статуса на звонок:', err.message);
    }
  }

  async function restoreUserStatus(userId) {
    const uid = Number(userId);
    if (isUserInAnyCall(uid)) return;
    const prev = savedStatuses.get(uid) || { presence_status: 'available', status_text: null };
    savedStatuses.delete(uid);

    try {
      await pool.query(
        'UPDATE users SET presence_status = $1, status_text = $2 WHERE id = $3',
        [prev.presence_status, prev.status_text, uid]
      );
      io.emit('profile-updated', {
        userId: uid,
        presence_status: prev.presence_status,
        status_text: prev.status_text,
      });
    } catch (err) {
      console.error('Ошибка восстановления статуса после звонка:', err.message);
    }
  }

  function broadcastCallState(call) {
    const summary = serializeCall(call);
    if (call.roomId) {
      io.to('room:' + call.roomId).emit('call:room-state', summary);
    }
    io.to('call:' + call.id).emit('call:state', summary);
  }

  async function removeParticipantFromCall(socket, callId) {
    const call = activeCalls.get(callId);
    if (!call) return;
    const userId = Number(socket.user.id);
    const existing = call.participants.get(userId);
    if (!existing || existing.socketId !== socket.id) return;

    call.participants.delete(userId);
    socket.leave('call:' + callId);

    io.to('call:' + callId).emit('call:peer-left', { callId, userId });

    if (call.participants.size === 0) {
      const emptySummary = {
        callId: call.id,
        title: call.title,
        mode: call.mode,
        roomId: call.roomId || null,
        meetingId: call.meetingId || null,
        participants: [],
      };
      if (call.roomId) {
        io.to('room:' + call.roomId).emit('call:room-state', emptySummary);
      }
      activeCalls.delete(callId);
    } else {
      broadcastCallState(call);
    }

    await restoreUserStatus(userId);
  }

  io.on('connection', (socket) => {
    const userId = Number(socket.user.id);

    socket.on('call:active-rooms', (cb) => {
      const list = [];
      for (const call of activeCalls.values()) {
        if (call.roomId || call.meetingId) {
          list.push(serializeCall(call));
        }
      }
      if (typeof cb === 'function') cb(list);
    });

    socket.on('call:join', async (data, cb) => {
      const answer = typeof cb === 'function' ? cb : () => {};
      try {
        const callId = String((data && data.callId) || '').trim().slice(0, 100);
        if (!callId) return answer({ error: 'Не указан идентификатор звонка' });

        const mode = data && data.mode === 'audio' ? 'audio' : 'video';
        const roomId = data && data.roomId ? Number(data.roomId) : null;
        const meetingId = data && data.meetingId ? Number(data.meetingId) : null;
        const title = String((data && data.title) || 'Корпоративный звонок').trim().slice(0, 150);
        const ring = Boolean(data && data.ring);
        const targetUserIds = Array.isArray(data && data.targetUserIds)
          ? [...new Set(data.targetUserIds.map(Number))].filter((id) => Number.isInteger(id) && id !== userId)
          : [];

        // Если пользователь был в другом звонке на этом же сокете — выходим из него
        for (const [oldId, oldCall] of activeCalls.entries()) {
          if (oldId !== callId && oldCall.participants.has(userId)) {
            await removeParticipantFromCall(socket, oldId);
          }
        }

        const uRes = await pool.query(
          'SELECT id, email, name, avatar_url, department, position, about, presence_status, status_text FROM users WHERE id = $1',
          [userId]
        );
        const me = uRes.rows[0] || { id: userId, name: 'Сотрудник', avatar_url: null, position: null };

        let call = activeCalls.get(callId);
        const isFirstJoiner = !call || call.participants.size === 0;
        if (!call) {
          call = {
            id: callId,
            title,
            mode,
            roomId,
            meetingId,
            participants: new Map(),
          };
          activeCalls.set(callId, call);
        }

        const participant = {
          userId,
          socketId: socket.id,
          name: me.name,
          avatar_url: me.avatar_url || null,
          position: me.position || null,
          audio: true,
          video: mode === 'video',
          screen: false,
        };

        call.participants.set(userId, participant);
        socket.join('call:' + callId);

        await enterOnCallStatus(userId);

        const peers = [...call.participants.values()]
          .filter((p) => p.userId !== userId)
          .map((p) => ({
            userId: p.userId,
            name: p.name,
            avatar_url: p.avatar_url,
            position: p.position,
            audio: p.audio,
            video: p.video,
            screen: p.screen,
          }));

        socket.to('call:' + callId).emit('call:peer-joined', {
          callId,
          participant: {
            userId: participant.userId,
            name: participant.name,
            avatar_url: participant.avatar_url,
            position: participant.position,
            audio: participant.audio,
            video: participant.video,
            screen: participant.screen,
          },
        });

        broadcastCallState(call);

        // Оповещаем собеседников о входящем звонке, если инициатор звонит в комнату или на встречу
        if (ring && isFirstJoiner) {
          let notifyIds = targetUserIds;
          if (!notifyIds.length && roomId) {
            const mem = await pool.query('SELECT user_id FROM room_members WHERE room_id = $1', [roomId]);
            notifyIds = mem.rows.map((r) => Number(r.user_id)).filter((id) => id !== userId);
          }
          notifyIds.forEach((uid) => {
            io.to('user:' + uid).emit('call:incoming', {
              callId,
              title: call.title,
              mode,
              roomId,
              meetingId,
              fromUser: {
                id: userId,
                name: me.name,
                avatar_url: me.avatar_url || null,
                position: me.position || null,
              },
            });
          });
        }

        answer({ ok: true, call: serializeCall(call), peers });
      } catch (err) {
        console.error('Ошибка входа в звонок:', err.message);
        answer({ error: 'Не удалось подключиться к звонку' });
      }
    });

    socket.on('call:signal', (data) => {
      try {
        const callId = String((data && data.callId) || '');
        const toUserId = Number(data && data.toUserId);
        if (!callId || !Number.isInteger(toUserId)) return;
        const call = activeCalls.get(callId);
        if (!call || !call.participants.has(userId)) return;

        const target = call.participants.get(toUserId);
        const payload = {
          callId,
          fromUserId: userId,
          description: data.description || null,
          candidate: data.candidate || null,
        };
        if (target && target.socketId) {
          io.to(target.socketId).emit('call:signal', payload);
        } else {
          io.to('user:' + toUserId).emit('call:signal', payload);
        }
      } catch (err) {}
    });

    socket.on('call:media-state', (data) => {
      const callId = String((data && data.callId) || '');
      const call = activeCalls.get(callId);
      if (!call) return;
      const p = call.participants.get(userId);
      if (!p) return;
      if (data.audio !== undefined) p.audio = Boolean(data.audio);
      if (data.video !== undefined) p.video = Boolean(data.video);
      if (data.screen !== undefined) p.screen = Boolean(data.screen);

      io.to('call:' + callId).emit('call:peer-media', {
        callId,
        userId,
        audio: p.audio,
        video: p.video,
        screen: p.screen,
      });
    });

    socket.on('call:decline', async (data) => {
      const callId = String((data && data.callId) || '');
      const fromUserId = Number(data && data.fromUserId);
      const uRes = await pool.query('SELECT name FROM users WHERE id = $1', [userId]).catch(() => ({ rows: [] }));
      const myName = uRes.rows[0] ? uRes.rows[0].name : 'Сотрудник';
      if (Number.isInteger(fromUserId)) {
        io.to('user:' + fromUserId).emit('call:declined', { callId, userId, name: myName });
      }
      io.to('call:' + callId).emit('call:declined', { callId, userId, name: myName });
    });

    socket.on('call:leave', async (data, cb) => {
      const callId = String((data && data.callId) || '');
      if (callId) {
        await removeParticipantFromCall(socket, callId);
      } else {
        for (const id of [...activeCalls.keys()]) {
          await removeParticipantFromCall(socket, id);
        }
      }
      if (typeof cb === 'function') cb({ ok: true });
    });

    socket.on('disconnect', async () => {
      for (const callId of [...activeCalls.keys()]) {
        await removeParticipantFromCall(socket, callId);
      }
    });
  });
}

module.exports = setupCalls;
