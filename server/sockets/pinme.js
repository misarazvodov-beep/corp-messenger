const { pool } = require('../db');

function setupPinMe(io) {
  io.on('connection', (socket) => {
    const userId = socket.user.id;

    // Закрепить сообщение только для себя (messageId равен null: открепить)
    socket.on('pin-for-me', async (data, cb) => {
      const answer = (x) => {
        if (typeof cb === 'function') cb(x);
      };
      try {
        const roomId = Number(data && data.roomId);
        const messageId = data && data.messageId ? Number(data.messageId) : null;
        let text = null;
        let author = null;

        if (messageId) {
          const m = await pool.query(
            `SELECT COALESCE(m.text, m.file_name, 'Вложение') AS text, u.name
             FROM messages m JOIN users u ON u.id = m.user_id
             WHERE m.id = $1 AND m.room_id = $2 AND m.deleted_at IS NULL`,
            [messageId, roomId]
          );
          if (m.rowCount === 0) return answer({ error: 'Сообщение не найдено' });
          text = m.rows[0].text;
          author = m.rows[0].name;
        }

        const r = await pool.query(
          'UPDATE room_members SET my_pinned_message_id = $1 WHERE room_id = $2 AND user_id = $3',
          [messageId, roomId, userId]
        );
        if (r.rowCount === 0) return answer({ error: 'Это не ваш чат' });

        // Сообщаем только самому пользователю (на всех его устройствах)
        io.to('user:' + userId).emit('pin-me-changed', { roomId, messageId, text, author });
        answer({ ok: true });
      } catch (err) {
        console.error('Ошибка закрепа для себя:', err.message);
        answer({ error: 'Не удалось закрепить' });
      }
    });
  });
}

module.exports = setupPinMe;