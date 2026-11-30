const { pool } = require('../db');

function setupActions(io) {
  io.on('connection', (socket) => {
    const userId = socket.user.id;
    const answer = (cb, data) => {
      if (typeof cb === 'function') cb(data);
    };

    // Изменить своё сообщение
    socket.on('edit-message', async (data, cb) => {
      try {
        const id = Number(data && data.messageId);
        const text = String((data && data.text) || '').trim().slice(0, 2000);
        if (!Number.isInteger(id) || !text) return answer(cb, { error: 'Пустое сообщение' });

        const r = await pool.query(
          `UPDATE messages SET text = $1, edited_at = NOW()
           WHERE id = $2 AND user_id = $3 AND deleted_at IS NULL
           RETURNING room_id, edited_at`,
          [text, id, userId]
        );
        if (r.rowCount === 0) return answer(cb, { error: 'Нельзя изменить это сообщение' });

        const roomId = r.rows[0].room_id;
        io.to('room:' + roomId).emit('message-edited', {
          id, roomId, text, edited_at: r.rows[0].edited_at,
        });
        answer(cb, { ok: true });
      } catch (err) {
        console.error('Ошибка изменения сообщения:', err.message);
        answer(cb, { error: 'Не удалось изменить сообщение' });
      }
    });

    // Удалить свои сообщения (одно или несколько)
    socket.on('delete-messages', async (data, cb) => {
      try {
        const ids = (Array.isArray(data && data.messageIds) ? data.messageIds : [])
          .map(Number)
          .filter((n) => Number.isInteger(n))
          .slice(0, 100);
        if (!ids.length) return answer(cb, { error: 'Нечего удалять' });

        const r = await pool.query(
          `UPDATE messages SET deleted_at = NOW()
           WHERE id = ANY($1::bigint[]) AND user_id = $2 AND deleted_at IS NULL
           RETURNING id, room_id`,
          [ids, userId]
        );
        if (r.rowCount === 0) return answer(cb, { error: 'Можно удалять только свои сообщения' });

        const byRoom = {};
        r.rows.forEach((row) => {
          (byRoom[row.room_id] = byRoom[row.room_id] || []).push(Number(row.id));
        });

        for (const roomId of Object.keys(byRoom)) {
          io.to('room:' + roomId).emit('messages-deleted', { roomId: Number(roomId), ids: byRoom[roomId] });
        }

        // Если удалили закреплённое, снимаем закреп
        const unpinned = await pool.query(
          `UPDATE rooms SET pinned_message_id = NULL
           WHERE pinned_message_id = ANY($1::bigint[]) RETURNING id`,
          [r.rows.map((row) => row.id)]
        );
        unpinned.rows.forEach((row) => {
          io.to('room:' + row.id).emit('pin-changed', { roomId: row.id, messageId: null });
        });

        answer(cb, { ok: true });
      } catch (err) {
        console.error('Ошибка удаления сообщений:', err.message);
        answer(cb, { error: 'Не удалось удалить' });
      }
    });

    // Закрепить сообщение или открепить (messageId равен null)
    socket.on('pin-message', async (data, cb) => {
      try {
        const roomId = Number(data && data.roomId);
        const messageId = data && data.messageId ? Number(data.messageId) : null;

        const member = await pool.query(
          'SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2',
          [roomId, userId]
        );
        if (member.rowCount === 0) return answer(cb, { error: 'Это не ваш чат' });

        let text = null;
        let author = null;
        if (messageId) {
          const m = await pool.query(
            `SELECT m.text, m.image_url, m.file_name, u.name FROM messages m
             JOIN users u ON u.id = m.user_id
             WHERE m.id = $1 AND m.room_id = $2 AND m.deleted_at IS NULL`,
            [messageId, roomId]
          );
          if (m.rowCount === 0) return answer(cb, { error: 'Сообщение не найдено' });
          text = m.rows[0].text || m.rows[0].file_name || 'Вложение';
          author = m.rows[0].name;
        }

        await pool.query('UPDATE rooms SET pinned_message_id = $1 WHERE id = $2', [messageId, roomId]);
        io.to('room:' + roomId).emit('pin-changed', { roomId, messageId, text, author });
        answer(cb, { ok: true });
      } catch (err) {
        console.error('Ошибка закрепа:', err.message);
        answer(cb, { error: 'Не удалось закрепить' });
      }
    });
  });
}

module.exports = setupActions;