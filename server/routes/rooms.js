const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { syncAllPresences, sanitizeFolders } = require('../presence');

const router = express.Router();

// Все запросы ниже доступны только вошедшим сотрудникам
router.use(requireAuth);

// 1. Список сотрудников со статусом в сети и корпоративным статусом
router.get('/users', async (req, res) => {
  try {
    await syncAllPresences(req.app.get('io')).catch(() => {});
    const result = await pool.query(
      `SELECT id, name, email, is_online, last_seen, avatar_url, department, position, about,
              presence_status, status_text, work_start, work_end, work_days, auto_schedule,
              (id = $1) AS is_me
       FROM users WHERE registered = TRUE ORDER BY name`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка сотрудников:', err.message);
    res.status(500).json({ error: 'Не удалось получить список сотрудников' });
  }
});

// 1.1. Пользовательские папки/вкладки чатов
router.get('/folders', async (req, res) => {
  try {
    const r = await pool.query('SELECT chat_folders FROM users WHERE id = $1', [req.user.id]);
    const raw = r.rows[0] ? r.rows[0].chat_folders : null;
    res.json(sanitizeFolders(raw));
  } catch (err) {
    console.error('Ошибка получения папок чатов:', err.message);
    res.status(500).json({ error: 'Не удалось загрузить вкладки чатов' });
  }
});

router.put('/folders', async (req, res) => {
  try {
    const folders = sanitizeFolders(req.body && req.body.folders);
    await pool.query(
      'UPDATE users SET chat_folders = $1::jsonb WHERE id = $2',
      [JSON.stringify(folders), req.user.id]
    );
    res.json(folders);
  } catch (err) {
    console.error('Ошибка сохранения папок чатов:', err.message);
    res.status(500).json({ error: 'Не удалось сохранить настройки папок' });
  }
});

// 2. Мои чаты. Для личного чата название - имя собеседника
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
         END AS name
       FROM rooms r
       JOIN room_members me ON me.room_id = r.id AND me.user_id = $1
       ORDER BY (SELECT MAX(created_at) FROM messages WHERE room_id = r.id) DESC NULLS LAST,
                r.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка чатов:', err.message);
    res.status(500).json({ error: 'Не удалось получить список чатов' });
  }
});

// 2.1. Поиск сообщений по всем чатам пользователя
router.get('/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json([]);
    const result = await pool.query(
      `SELECT m.id, m.room_id, m.text, m.file_name, m.created_at, u.name AS user_name, r.type AS room_type,
              CASE WHEN r.type = 'direct'
                THEN (SELECT u2.name FROM room_members rm2 JOIN users u2 ON u2.id = rm2.user_id WHERE rm2.room_id = r.id AND rm2.user_id <> $1 LIMIT 1)
                ELSE r.name
              END AS room_name
       FROM messages m
       JOIN room_members rm ON rm.room_id = m.room_id AND rm.user_id = $1
       JOIN rooms r ON r.id = m.room_id
       JOIN users u ON u.id = m.user_id
       WHERE m.deleted_at IS NULL AND (COALESCE(m.text, '') ILIKE $2 OR COALESCE(m.file_name, '') ILIKE $2)
       ORDER BY m.id DESC
       LIMIT 30`,
      [req.user.id, `%${q}%`]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка поиска:', err.message);
    res.status(500).json({ error: 'Не удалось выполнить поиск' });
  }
});

// 3. Открыть личный чат с сотрудником (если чата нет, создаём)
router.post('/rooms/direct', async (req, res) => {
  const otherId = Number(req.body.userId);

  if (!Number.isInteger(otherId) || otherId === req.user.id) {
    return res.status(400).json({ error: 'Выберите другого сотрудника' });
  }

  const client = await pool.connect();
  try {
    const existing = await client.query(
      `SELECT r.id FROM rooms r
       JOIN room_members a ON a.room_id = r.id AND a.user_id = $1
       JOIN room_members b ON b.room_id = r.id AND b.user_id = $2
       WHERE r.type = 'direct'
       LIMIT 1`,
      [req.user.id, otherId]
    );
    if (existing.rowCount > 0) {
      return res.json({ id: existing.rows[0].id });
    }

    await client.query('BEGIN');
    const room = await client.query(
      `INSERT INTO rooms (type) VALUES ('direct') RETURNING id`
    );
    const roomId = room.rows[0].id;
    await client.query(
      `INSERT INTO room_members (room_id, user_id) VALUES ($1, $2), ($1, $3)`,
      [roomId, req.user.id, otherId]
    );
    await client.query('COMMIT');

    const io = req.app.get('io');
    if (io) {
      io.in('user:' + req.user.id).socketsJoin('room:' + roomId);
      io.in('user:' + otherId).socketsJoin('room:' + roomId);
      io.to('user:' + otherId).emit('rooms-changed');
    }

    res.json({ id: roomId });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Ошибка личного чата:', err.message);
    res.status(500).json({ error: 'Не удалось открыть чат' });
  } finally {
    client.release();
  }
});

// 4. Создать групповой чат (канал или отдел)
router.post('/rooms/group', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const memberIds = Array.isArray(req.body.memberIds) ? req.body.memberIds : [];

  if (!name) {
    return res.status(400).json({ error: 'Введите название чата' });
  }

  // Создатель всегда входит в чат, дубликаты убираем
  const ids = [...new Set([req.user.id, ...memberIds.map(Number)])]
    .filter((id) => Number.isInteger(id));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const room = await client.query(
      `INSERT INTO rooms (name, type) VALUES ($1, 'group') RETURNING id`,
      [name]
    );
    const roomId = room.rows[0].id;
    for (const id of ids) {
      await client.query(
        `INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)`,
        [roomId, id]
      );
    }
    await client.query('COMMIT');

    const io = req.app.get('io');
    if (io) {
      ids.forEach((uid) => {
        io.in('user:' + uid).socketsJoin('room:' + roomId);
        io.to('user:' + uid).emit('rooms-changed');
      });
    }

    res.json({ id: roomId });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Ошибка группового чата:', err.message);
    res.status(500).json({ error: 'Не удалось создать чат' });
  } finally {
    client.release();
  }
});

// 4.1. Участники чата
router.get('/rooms/:id/members', async (req, res) => {
  try {
    const roomId = Number(req.params.id);
    const member = await pool.query(
      `SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2`,
      [roomId, req.user.id]
    );
    if (member.rowCount === 0) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.avatar_url, u.department, u.position, u.is_online, u.last_seen, u.presence_status, u.status_text
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = $1
       ORDER BY u.name`,
      [roomId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка участников чата:', err.message);
    res.status(500).json({ error: 'Не удалось получить участников' });
  }
});

// 4.2. Добавить участника в групповой чат
router.post('/rooms/:id/members', async (req, res) => {
  try {
    const roomId = Number(req.params.id);
    const targetUserId = Number(req.body.userId);
    if (!Number.isInteger(targetUserId)) {
      return res.status(400).json({ error: 'Выберите сотрудника' });
    }
    const member = await pool.query(
      `SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2`,
      [roomId, req.user.id]
    );
    if (member.rowCount === 0) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    const roomInfo = await pool.query(`SELECT type FROM rooms WHERE id = $1`, [roomId]);
    if (roomInfo.rowCount === 0 || roomInfo.rows[0].type !== 'group') {
      return res.status(400).json({ error: 'Добавлять участников можно только в групповые чаты' });
    }
    await pool.query(
      `INSERT INTO room_members (room_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [roomId, targetUserId]
    );
    const io = req.app.get('io');
    if (io) {
      io.in('user:' + targetUserId).socketsJoin('room:' + roomId);
      io.to('user:' + targetUserId).emit('rooms-changed');
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Ошибка добавления участника:', err.message);
    res.status(500).json({ error: 'Не удалось добавить участника' });
  }
});

// 4.3. Файлы и медиа чата
router.get('/rooms/:id/files', async (req, res) => {
  try {
    const roomId = Number(req.params.id);
    const member = await pool.query(
      `SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2`,
      [roomId, req.user.id]
    );
    if (member.rowCount === 0) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    const result = await pool.query(
      `SELECT m.id, m.image_url, m.file_url, m.file_name, m.created_at, u.name AS user_name
       FROM messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.room_id = $1 AND m.deleted_at IS NULL AND (m.image_url IS NOT NULL OR m.file_url IS NOT NULL)
       ORDER BY m.id DESC`,
      [roomId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка файлов чата:', err.message);
    res.status(500).json({ error: 'Не удалось получить файлы' });
  }
});

// 4.4. Закрепить или открепить чат в списке чатов пользователя
router.post('/rooms/:id/pin', async (req, res) => {
  try {
    const roomId = Number(req.params.id);
    if (!Number.isInteger(roomId)) {
      return res.status(400).json({ error: 'Некорректный ID чата' });
    }
    const pinned = Boolean(req.body && req.body.pinned);
    const updated = await pool.query(
      `UPDATE room_members
       SET is_pinned = $1, pinned_at = CASE WHEN $1 THEN NOW() ELSE NULL END
       WHERE room_id = $2 AND user_id = $3
       RETURNING is_pinned, pinned_at`,
      [pinned, roomId, req.user.id]
    );
    if (updated.rowCount === 0) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    res.json({ ok: true, is_pinned: Boolean(updated.rows[0].is_pinned), pinned_at: updated.rows[0].pinned_at });
  } catch (err) {
    console.error('Ошибка закрепления чата:', err.message);
    res.status(500).json({ error: 'Не удалось обновить закрепление чата' });
  }
});

// 5. История сообщений чата (последние 100). Только для участников чата
router.get('/rooms/:id/messages', async (req, res) => {
  try {
    const roomId = Number(req.params.id);

    const member = await pool.query(
      `SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2`,
      [roomId, req.user.id]
    );
    if (member.rowCount === 0) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }

    const result = await pool.query(
      `SELECT m.id, m.room_id, m.user_id, u.name AS user_name, u.avatar_url AS user_avatar, u.position AS user_position,
              m.text, m.image_url, m.file_url, m.file_name, m.created_at, m.edited_at, m.forwarded_from, m.reply_to_id, m.poll_id, m.approval_id,
              m.thread_root_id, m.also_in_room,
              EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = m.room_id AND rm.user_id <> m.user_id AND rm.last_read_message_id >= m.id) AS is_read,
              (SELECT COALESCE(r.text, r.file_name, 'Вложение') FROM messages r WHERE r.id = m.reply_to_id) AS reply_text,
              (SELECT ru.name FROM messages r JOIN users ru ON ru.id = r.user_id WHERE r.id = m.reply_to_id) AS reply_author,
              (SELECT COALESCE(tr.text, tr.file_name, 'Вложение') FROM messages tr WHERE tr.id = m.thread_root_id) AS thread_root_preview,
              (SELECT COUNT(*)::int FROM messages t WHERE t.thread_root_id = m.id AND t.deleted_at IS NULL) AS thread_count,
              (SELECT MAX(t.created_at) FROM messages t WHERE t.thread_root_id = m.id AND t.deleted_at IS NULL) AS thread_last_at,
              COALESCE((
                SELECT json_agg(tp) FROM (
                  SELECT DISTINCT ON (tu.id) tu.id, tu.name, tu.avatar_url
                  FROM messages tm
                  JOIN users tu ON tu.id = tm.user_id
                  WHERE tm.thread_root_id = m.id AND tm.deleted_at IS NULL
                  ORDER BY tu.id, tm.created_at DESC
                  LIMIT 3
                ) tp
              ), '[]'::json) AS thread_participants,
              COALESCE((
                SELECT json_agg(agg) FROM (
                  SELECT mr.emoji, COUNT(*)::int AS count, BOOL_OR(mr.user_id = $2) AS mine,
                         array_agg(ru.name ORDER BY mr.created_at) AS users
                  FROM message_reactions mr
                  JOIN users ru ON ru.id = mr.user_id
                  WHERE mr.message_id = m.id
                  GROUP BY mr.emoji
                ) agg
              ), '[]'::json) AS reactions
       FROM messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.room_id = $1 AND m.deleted_at IS NULL
         AND (m.thread_root_id IS NULL OR m.also_in_room = TRUE)
       ORDER BY m.id DESC
       LIMIT 100`,
      [roomId, req.user.id]
    );
    res.json(result.rows.reverse());
  } catch (err) {
    console.error('Ошибка истории:', err.message);
    res.status(500).json({ error: 'Не удалось получить сообщения' });
  }
});

// 6. Загрузить тред (родительское сообщение и все ответы в ветке)
router.get('/messages/:id/thread', async (req, res) => {
  try {
    const msgId = Number(req.params.id);
    if (!Number.isInteger(msgId)) {
      return res.status(400).json({ error: 'Некорректный ID сообщения' });
    }

    const lookup = await pool.query(
      `SELECT id, room_id, thread_root_id FROM messages WHERE id = $1 AND deleted_at IS NULL`,
      [msgId]
    );
    if (lookup.rowCount === 0) {
      return res.status(404).json({ error: 'Сообщение не найдено' });
    }

    const rootId = lookup.rows[0].thread_root_id || lookup.rows[0].id;
    const roomId = lookup.rows[0].room_id;

    const member = await pool.query(
      `SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2`,
      [roomId, req.user.id]
    );
    if (member.rowCount === 0) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }

    const rootRes = await pool.query(
      `SELECT m.id, m.room_id, m.user_id, u.name AS user_name, u.avatar_url AS user_avatar, u.position AS user_position,
              m.text, m.image_url, m.file_url, m.file_name, m.created_at, m.edited_at, m.forwarded_from, m.poll_id
       FROM messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.id = $1 AND m.deleted_at IS NULL`,
      [rootId]
    );
    if (rootRes.rowCount === 0) {
      return res.status(404).json({ error: 'Корневое сообщение не найдено' });
    }

    const repliesRes = await pool.query(
      `SELECT m.id, m.room_id, m.user_id, u.name AS user_name, u.avatar_url AS user_avatar, u.position AS user_position,
              m.text, m.image_url, m.file_url, m.file_name, m.created_at, m.edited_at, m.thread_root_id, m.also_in_room,
              COALESCE((
                SELECT json_agg(agg) FROM (
                  SELECT mr.emoji, COUNT(*)::int AS count, BOOL_OR(mr.user_id = $2) AS mine,
                         array_agg(ru.name ORDER BY mr.created_at) AS users
                  FROM message_reactions mr
                  JOIN users ru ON ru.id = mr.user_id
                  WHERE mr.message_id = m.id
                  GROUP BY mr.emoji
                ) agg
              ), '[]'::json) AS reactions
       FROM messages m
       JOIN users u ON u.id = m.user_id
       WHERE m.thread_root_id = $1 AND m.deleted_at IS NULL
       ORDER BY m.id ASC`,
      [rootId, req.user.id]
    );

    res.json({ root: rootRes.rows[0], replies: repliesRes.rows });
  } catch (err) {
    console.error('Ошибка загрузки треда:', err.message);
    res.status(500).json({ error: 'Не удалось загрузить тред' });
  }
});

module.exports = router;