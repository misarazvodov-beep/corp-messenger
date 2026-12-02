const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { VALID_STATUSES, syncUserPresence } = require('../presence');

function setupChat(io) {
  // При запуске сервера все считаются "не в сети"
  pool.query('UPDATE users SET is_online = FALSE').catch((err) => {
    console.error('Ошибка сброса статусов:', err.message);
  });

  // Проверяем пропуск у каждого, кто подключается
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      socket.user = jwt.verify(token, process.env.JWT_SECRET);
      next();
    } catch (err) {
      next(new Error('Нужно войти'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    console.log('Подключился сотрудник:', socket.user.email);

    // Личная "комната" сотрудника: по ней можно написать ему на любом устройстве
    socket.join('user:' + userId);

    try {
      // Заходим во все свои чаты
      const rooms = await pool.query(
        'SELECT room_id FROM room_members WHERE user_id = $1',
        [userId]
      );
      rooms.rows.forEach((r) => socket.join('room:' + r.room_id));

      // Отмечаем "в сети" и синхронизируем автостатус (график/отпуск)
      await pool.query('UPDATE users SET is_online = TRUE, logged_out = FALSE WHERE id = $1', [userId]);
      await syncUserPresence(userId, io);
      io.emit('presence', { userId, isOnline: true });
    } catch (err) {
      console.error('Ошибка при подключении:', err.message);
    }

    // Отправка сообщения (в чат или в тред)
    socket.on('send-message', async (data, callback) => {
      const reply = typeof callback === 'function' ? callback : () => {};

      try {
        const roomId = Number(data && data.roomId);
        const text = String((data && data.text) || '').trim().slice(0, 2000);
        const imageUrl = data && data.imageUrl ? String(data.imageUrl) : null;
        const fileUrl = data && data.fileUrl && String(data.fileUrl).startsWith('/uploads/') && !String(data.fileUrl).includes('..') ? String(data.fileUrl) : null;
        const fileName = fileUrl ? String((data && data.fileName) || 'Файл').slice(0, 200) : null;
        const replyToId = data && data.replyToId ? Number(data.replyToId) : null;
        const forwardedFrom = data && data.forwardedFrom ? String(data.forwardedFrom).slice(0, 100) : null;
        const rawThreadId = data && data.threadRootId ? Number(data.threadRootId) : null;
        const alsoInRoom = Boolean(rawThreadId && data && data.alsoInRoom);

        if (!Number.isInteger(roomId) || (!text && !imageUrl && !fileUrl)) {
          return reply({ error: 'Пустое сообщение' });
        }
        if (imageUrl && !imageUrl.startsWith('/uploads/')) {
          return reply({ error: 'Неверная картинка' });
        }

        // Писать можно только в свои чаты
        const member = await pool.query(
          'SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2',
          [roomId, userId]
        );
        if (member.rowCount === 0) {
          return reply({ error: 'Это не ваш чат' });
        }

        let resolvedThreadRootId = null;
        let threadRootPreview = null;
        if (rawThreadId && Number.isInteger(rawThreadId)) {
          const targetRes = await pool.query(
            `SELECT id, room_id, thread_root_id, COALESCE(text, file_name, 'Вложение') AS preview
             FROM messages WHERE id = $1 AND room_id = $2 AND deleted_at IS NULL`,
            [rawThreadId, roomId]
          );
          if (targetRes.rowCount === 0) {
            return reply({ error: 'Сообщение для треда не найдено' });
          }
          const tRow = targetRes.rows[0];
          resolvedThreadRootId = tRow.thread_root_id ? Number(tRow.thread_root_id) : Number(tRow.id);
          if (tRow.thread_root_id) {
            const rootLookup = await pool.query(
              `SELECT COALESCE(text, file_name, 'Вложение') AS preview FROM messages WHERE id = $1 AND room_id = $2`,
              [resolvedThreadRootId, roomId]
            );
            threadRootPreview = rootLookup.rows[0] ? rootLookup.rows[0].preview : tRow.preview;
          } else {
            threadRootPreview = tRow.preview;
          }
        }

        const saved = await pool.query(
          `INSERT INTO messages (room_id, user_id, text, image_url, file_url, file_name, reply_to_id, forwarded_from, thread_root_id, also_in_room)
           VALUES ($1, $2, $3, $4, $5, $6, (SELECT id FROM messages WHERE id = $7 AND room_id = $1), $8, $9, $10)
           RETURNING id, created_at`,
          [roomId, userId, text || null, imageUrl, fileUrl, fileName, replyToId, forwardedFrom, resolvedThreadRootId, alsoInRoom]
        );
        const author = await pool.query('SELECT name, avatar_url, position FROM users WHERE id = $1', [userId]);

        let quoted = null;
        if (replyToId) {
          const rr = await pool.query(
            'SELECT m.id, m.text, m.file_name, u.name FROM messages m JOIN users u ON u.id = m.user_id WHERE m.id = $1 AND m.room_id = $2',
            [replyToId, roomId]
          );
          quoted = rr.rows[0] || null;
        }

        const authorRow = author.rows[0] || { name: 'Сотрудник', avatar_url: null, position: null };
        const message = {
          id: saved.rows[0].id,
          room_id: roomId,
          user_id: userId,
          user_name: authorRow.name,
          user_avatar: authorRow.avatar_url || null,
          user_position: authorRow.position || null,
          text: text || null,
          image_url: imageUrl,
          file_url: fileUrl,
          file_name: fileName,
          reply_to_id: quoted ? quoted.id : null,
          reply_text: quoted ? quoted.text || quoted.file_name || 'Вложение' : null,
          reply_author: quoted ? quoted.name : null,
          forwarded_from: forwardedFrom,
          thread_root_id: resolvedThreadRootId,
          also_in_room: alsoInRoom,
          thread_root_preview: threadRootPreview,
          thread_count: 0,
          thread_last_at: null,
          thread_participants: [],
          reactions: [],
          created_at: saved.rows[0].created_at,
        };

        // Всех участников подключаем к комнате (вдруг чат только что создан)
        const members = await pool.query(
          'SELECT user_id FROM room_members WHERE room_id = $1',
          [roomId]
        );
        members.rows.forEach((m) => {
          io.in('user:' + m.user_id).socketsJoin('room:' + roomId);
        });

        if (resolvedThreadRootId) {
          const statsRes = await pool.query(
            `SELECT COUNT(*)::int AS thread_count, MAX(created_at) AS thread_last_at
             FROM messages WHERE thread_root_id = $1 AND deleted_at IS NULL`,
            [resolvedThreadRootId]
          );
          const partRes = await pool.query(
            `SELECT DISTINCT ON (u.id) u.id, u.name, u.avatar_url
             FROM messages m JOIN users u ON u.id = m.user_id
             WHERE m.thread_root_id = $1 AND m.deleted_at IS NULL
             ORDER BY u.id, m.created_at DESC LIMIT 3`,
            [resolvedThreadRootId]
          );
          const threadSummary = {
            thread_root_id: resolvedThreadRootId,
            thread_count: statsRes.rows[0] ? Number(statsRes.rows[0].thread_count) : 1,
            thread_last_at: statsRes.rows[0] ? statsRes.rows[0].thread_last_at : message.created_at,
            thread_participants: partRes.rows || [],
          };
          io.to('room:' + roomId).emit('thread-message', {
            roomId,
            threadRootId: resolvedThreadRootId,
            message,
            threadSummary,
          });
          if (alsoInRoom) {
            io.to('room:' + roomId).emit('new-message', message);
          }
        } else {
          io.to('room:' + roomId).emit('new-message', message);
        }
        reply({ ok: true, message });
      } catch (err) {
        console.error('Ошибка отправки сообщения:', err.message);
        reply({ error: 'Не удалось отправить сообщение' });
      }
    });

    // Индикатор набора текста
    socket.on('typing', async (data) => {
      try {
        const roomId = Number(data && data.roomId);
        const isTyping = Boolean(data && data.isTyping);
        if (!Number.isInteger(roomId)) return;
        const u = await pool.query('SELECT name FROM users WHERE id = $1', [userId]);
        const userName = u.rows[0] ? u.rows[0].name : 'Сотрудник';
        socket.to('room:' + roomId).emit('user-typing', { roomId, userId, userName, isTyping });
      } catch (err) {
        // ignore transient typing errors
      }
    });

    // Быстрая смена корпоративного статуса
    socket.on('set-status', async (data, cb) => {
      const answer = typeof cb === 'function' ? cb : () => {};
      try {
        const presenceStatus = VALID_STATUSES.includes(data && data.presenceStatus) ? data.presenceStatus : 'available';
        const statusText = String((data && data.statusText) || '').trim().slice(0, 120) || null;
        await pool.query(
          'UPDATE users SET presence_status = $1, status_text = $2 WHERE id = $3',
          [presenceStatus, statusText, userId]
        );
        io.emit('profile-updated', { userId, presence_status: presenceStatus, status_text: statusText });
        answer({ ok: true });
      } catch (err) {
        answer({ error: 'Не удалось обновить статус' });
      }
    });

    // Сотрудник отключился
    socket.on('disconnect', async () => {
      try {
        // Если у него остались открытые вкладки, он всё ещё в сети
        const left = await io.in('user:' + userId).fetchSockets();
        if (left.length === 0) {
          await pool.query(
            'UPDATE users SET is_online = FALSE, last_seen = NOW() WHERE id = $1',
            [userId]
          );
          await syncUserPresence(userId, io);
          io.emit('presence', { userId, isOnline: false });
        }
      } catch (err) {
        console.error('Ошибка при отключении:', err.message);
      }
    });
  });
}

module.exports = setupChat;