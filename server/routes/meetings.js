const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// Встреча вместе со списком участников и их ответами
const SELECT_MEETING = `
  SELECT m.id, m.topic, m.description, m.location, m.starts_at, m.duration_minutes,
         m.status, m.organizer_id, o.name AS organizer_name,
         COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', u.name, 'status', g.status) ORDER BY u.name)
                   FROM meeting_guests g JOIN users u ON u.id = g.user_id
                   WHERE g.meeting_id = m.id), '[]'::json) AS guests
  FROM meetings m
  JOIN users o ON o.id = m.organizer_id`;

async function getMeeting(id) {
  const result = await pool.query(SELECT_MEETING + ' WHERE m.id = $1', [id]);
  return result.rows[0];
}

// Сообщаем организатору и всем участникам в реальном времени
function notify(req, meeting, event) {
  const io = req.app.get('io');
  if (!io) return;
  let target = io;
  [meeting.organizer_id, ...meeting.guests.map((g) => g.id)].forEach((id) => {
    target = target.to('user:' + id);
  });
  target.emit('meeting-event', { event, byUserId: req.user.id, meeting });
}

// Мои встречи: назначенные мной и те, куда меня пригласили
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      SELECT_MEETING +
        ` WHERE m.organizer_id = $1
          OR EXISTS (SELECT 1 FROM meeting_guests g WHERE g.meeting_id = m.id AND g.user_id = $1)
          ORDER BY m.starts_at`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка встреч:', err.message);
    res.status(500).json({ error: 'Не удалось получить встречи' });
  }
});

// Назначить встречу нескольким участникам
router.post('/', async (req, res) => {
  const client = await pool.connect();
  try {
    const ids = [...new Set((Array.isArray(req.body.guestIds) ? req.body.guestIds : []).map(Number))]
      .filter((n) => Number.isInteger(n) && n !== req.user.id)
      .slice(0, 20);
    const topic = String(req.body.topic || '').trim();
    const description = String(req.body.description || '').trim().slice(0, 1000) || null;
    const location = String(req.body.location || '').trim().slice(0, 200) || null;
    const startsAt = new Date(String(req.body.startsAt || ''));
    const duration = Number(req.body.durationMinutes) || 60;

    if (!ids.length) return res.status(400).json({ error: 'Выберите хотя бы одного участника' });
    if (topic.length < 2 || topic.length > 150) {
      return res.status(400).json({ error: 'Укажите тему встречи' });
    }
    if (isNaN(startsAt) || startsAt <= new Date()) {
      return res.status(400).json({ error: 'Выберите дату и время в будущем' });
    }
    if (startsAt > new Date(Date.now() + 366 * 24 * 3600 * 1000)) {
      return res.status(400).json({ error: 'Встречу можно назначить не дальше чем на год' });
    }
    if (!Number.isInteger(duration) || duration < 15 || duration > 480) {
      return res.status(400).json({ error: 'Длительность: от 15 минут до 8 часов' });
    }

    const found = await client.query(
      'SELECT id FROM users WHERE id = ANY($1::int[]) AND registered = TRUE',
      [ids]
    );
    if (found.rowCount !== ids.length) {
      return res.status(400).json({ error: 'Участник не найден' });
    }

    // Предупреждаем, если время пересекается с другой встречей
    if (!req.body.force) {
      const busy = await client.query(
        `SELECT DISTINCT u.name FROM users u
         WHERE u.id = ANY($1::int[]) AND (
           EXISTS (SELECT 1 FROM meetings m
                   WHERE m.organizer_id = u.id AND m.status <> 'cancelled'
                     AND m.starts_at < $2::timestamptz + ($3::int * INTERVAL '1 minute')
                     AND m.starts_at + (m.duration_minutes * INTERVAL '1 minute') > $2::timestamptz)
           OR EXISTS (SELECT 1 FROM meeting_guests g JOIN meetings m ON m.id = g.meeting_id
                      WHERE g.user_id = u.id AND g.status = 'accepted' AND m.status <> 'cancelled'
                        AND m.starts_at < $2::timestamptz + ($3::int * INTERVAL '1 minute')
                        AND m.starts_at + (m.duration_minutes * INTERVAL '1 minute') > $2::timestamptz))`,
        [[req.user.id, ...ids], startsAt.toISOString(), duration]
      );
      if (busy.rowCount > 0) {
        const names = busy.rows.map((r) => r.name).join(', ');
        return res.status(409).json({ conflict: true, error: 'В это время уже есть встреча: ' + names });
      }
    }

    await client.query('BEGIN');
    const created = await client.query(
      `INSERT INTO meetings (organizer_id, topic, description, location, starts_at, duration_minutes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [req.user.id, topic, description, location, startsAt.toISOString(), duration]
    );
    await client.query(
      'INSERT INTO meeting_guests (meeting_id, user_id) SELECT $1, UNNEST($2::int[])',
      [created.rows[0].id, ids]
    );
    await client.query('COMMIT');

    const meeting = await getMeeting(created.rows[0].id);
    notify(req, meeting, 'created');
    res.json(meeting);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Ошибка создания встречи:', err.message);
    res.status(500).json({ error: 'Не удалось назначить встречу' });
  } finally {
    client.release();
  }
});

router.getMeeting = getMeeting;
router.notify = notify;
module.exports = router;