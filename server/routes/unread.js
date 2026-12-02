const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// Доступно только вошедшим сотрудникам
router.use(requireAuth);

// Мои чаты с числом непрочитанных и превью последнего сообщения
router.get('/rooms', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT r.id, r.type,
         CASE WHEN r.type = 'direct'
           THEN (SELECT u.name FROM room_members m
                 JOIN users u ON u.id = m.user_id
                 WHERE m.room_id = r.id AND m.user_id <> $1
                 LIMIT 1)
           ELSE r.name
         END AS name,
         (CASE WHEN r.type = 'direct' THEN (SELECT m2.user_id FROM room_members m2 WHERE m2.room_id = r.id AND m2.user_id <> $1 LIMIT 1) END) AS other_user_id,
         (SELECT COUNT(*)::int FROM room_members rm_cnt WHERE rm_cnt.room_id = r.id) AS member_count,
         r.pinned_message_id,
         me.my_pinned_message_id,
         me.is_pinned,
         me.pinned_at,
         (SELECT COALESCE(pm.text, pm.file_name, 'Вложение') FROM messages pm WHERE pm.id = me.my_pinned_message_id AND pm.deleted_at IS NULL) AS my_pinned_text,
         (SELECT pu.name FROM messages pm JOIN users pu ON pu.id = pm.user_id WHERE pm.id = me.my_pinned_message_id) AS my_pinned_author,
         (SELECT COALESCE(pm.text, pm.file_name, 'Вложение') FROM messages pm WHERE pm.id = r.pinned_message_id) AS pinned_text,
         (SELECT pu.name FROM messages pm JOIN users pu ON pu.id = pm.user_id WHERE pm.id = r.pinned_message_id) AS pinned_author,
         (SELECT COALESCE(lm.text, lm.file_name, 'Вложение') FROM messages lm WHERE lm.room_id = r.id AND lm.deleted_at IS NULL ORDER BY lm.id DESC LIMIT 1) AS last_message_text,
         (SELECT lu.name FROM messages lm JOIN users lu ON lu.id = lm.user_id WHERE lm.room_id = r.id AND lm.deleted_at IS NULL ORDER BY lm.id DESC LIMIT 1) AS last_message_author,
         (SELECT lm.created_at FROM messages lm WHERE lm.room_id = r.id AND lm.deleted_at IS NULL ORDER BY lm.id DESC LIMIT 1) AS last_message_at,
         (SELECT COUNT(*)::int FROM messages msg
          WHERE msg.room_id = r.id
            AND msg.id > me.last_read_message_id
            AND msg.deleted_at IS NULL
            AND msg.user_id <> $1) AS unread
       FROM rooms r
       JOIN room_members me ON me.room_id = r.id AND me.user_id = $1
       ORDER BY me.is_pinned DESC,
                me.pinned_at DESC NULLS LAST,
                (SELECT MAX(created_at) FROM messages WHERE room_id = r.id) DESC NULLS LAST,
                r.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка чатов:', err.message);
    res.status(500).json({ error: 'Не удалось получить список чатов' });
  }
});

// Отметить чат прочитанным до последнего сообщения
router.post('/rooms/:id/read', async (req, res) => {
  try {
    await pool.query(
      `UPDATE room_members
       SET last_read_message_id = COALESCE(
         (SELECT MAX(id) FROM messages WHERE room_id = $1), 0)
       WHERE room_id = $1 AND user_id = $2`,
      [Number(req.params.id), req.user.id]
    );
    const io = req.app.get('io');
    if (io) {
      io.to('room:' + Number(req.params.id)).emit('room-read', {
        roomId: Number(req.params.id),
        readerId: req.user.id,
      });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Ошибка отметки прочитанного:', err.message);
    res.status(500).json({ error: 'Не удалось сохранить' });
  }
});

module.exports = router;