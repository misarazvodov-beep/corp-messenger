const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const SELECT_MEETING = `
  SELECT m.id, m.topic, m.description, m.location, m.starts_at, m.status,
         m.organizer_id, m.guest_id,
         o.name AS organizer_name, g.name AS guest_name
  FROM meetings m
  JOIN users o ON o.id = m.organizer_id
  JOIN users g ON g.id = m.guest_id`;

async function getMeeting(id) {
  const result = await pool.query(SELECT_MEETING + ' WHERE m.id = $1', [id]);
  return result.rows[0];
}

// Сообщаем обоим участникам в реальном времени
function notify(req, meeting, event) {
  const io = req.app.get('io');
  if (!io) return;
  io.to('user:' + meeting.organizer_id)
    .to('user:' + meeting.guest_id)
    .emit('meeting-event', { event, byUserId: req.user.id, meeting });
}

// Мои встречи: назначенные мной и те, куда меня пригласили
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      SELECT_MEETING +
        ' WHERE m.organizer_id = $1 OR m.guest_id = $1 ORDER BY m.starts_at',
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка встреч:', err.message);
    res.status(500).json({ error: 'Не удалось получить встречи' });
  }
});

// Назначить встречу
router.post('/', async (req, res) => {
  try {
    const guestId = Number(req.body.guestId);
    const topic = String(req.body.topic || '').trim();
    const description = String(req.body.description || '').trim().slice(0, 1000) || null;
    const location = String(req.body.location || '').trim().slice(0, 200) || null;
    const startsAt = new Date(String(req.body.startsAt || ''));

    if (!Number.isInteger(guestId) || guestId === req.user.id) {
      return res.status(400).json({ error: 'Выберите другого сотрудника' });
    }
    if (topic.length < 2 || topic.length > 150) {
      return res.status(400).json({ error: 'Укажите тему встречи' });
    }
    if (isNaN(startsAt) || startsAt <= new Date()) {
      return res.status(400).json({ error: 'Выберите дату и время в будущем' });
    }
    if (startsAt > new Date(Date.now() + 366 * 24 * 3600 * 1000)) {
      return res.status(400).json({ error: 'Встречу можно назначить не дальше чем на год' });
    }

    const guest = await pool.query(
      'SELECT id FROM users WHERE id = $1 AND registered = TRUE',
      [guestId]
    );
    if (guest.rowCount === 0) {
      return res.status(400).json({ error: 'Сотрудник не найден' });
    }

    // Предупреждаем, если у кого-то уже есть принятая встреча в этот час
    if (!req.body.force) {
      const busy = await pool.query(
        `SELECT DISTINCT u.name
         FROM meetings m
         JOIN users u ON u.id IN (m.organizer_id, m.guest_id)
         WHERE m.status = 'accepted'
           AND m.starts_at > $3::timestamptz - INTERVAL '1 hour'
           AND m.starts_at < $3::timestamptz + INTERVAL '1 hour'
           AND u.id IN ($1, $2)`,
        [req.user.id, guestId, startsAt.toISOString()]
      );
      if (busy.rowCount > 0) {
        const names = busy.rows.map((r) => r.name).join(', ');
        return res.status(409).json({
          conflict: true,
          error: 'В это время уже есть встреча: ' + names,
        });
      }
    }

    const created = await pool.query(
      `INSERT INTO meetings (organizer_id, guest_id, topic, description, location, starts_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [req.user.id, guestId, topic, description, location, startsAt.toISOString()]
    );

    const meeting = await getMeeting(created.rows[0].id);
    notify(req, meeting, 'created');
    res.json(meeting);
  } catch (err) {
    console.error('Ошибка создания встречи:', err.message);
    res.status(500).json({ error: 'Не удалось назначить встречу' });
  }
});

// Принять, отклонить или отменить встречу
async function change(req, res, action) {
  try {
    const meeting = await getMeeting(Number(req.params.id));
    if (!meeting) return res.status(404).json({ error: 'Встреча не найдена' });

    const isOrganizer = meeting.organizer_id === req.user.id;
    const isGuest = meeting.guest_id === req.user.id;
    if (!isOrganizer && !isGuest) {
      return res.status(403).json({ error: 'Это не ваша встреча' });
    }

    let next = null;
    if (action === 'accept' && isGuest && meeting.status === 'pending') next = 'accepted';
    if (action === 'decline' && isGuest && meeting.status === 'pending') next = 'declined';
    if (
      action === 'cancel' &&
      ((isOrganizer && ['pending', 'accepted'].includes(meeting.status)) ||
        (isGuest && meeting.status === 'accepted'))
    ) {
      next = 'cancelled';
    }

    if (!next) {
      return res.status(400).json({ error: 'Сейчас это действие недоступно' });
    }
    if (action !== 'cancel' && new Date(meeting.starts_at) < new Date()) {
      return res.status(400).json({ error: 'Встреча уже прошла' });
    }

    await pool.query('UPDATE meetings SET status = $1, updated_at = NOW() WHERE id = $2', [
      next,
      meeting.id,
    ]);

    const updated = await getMeeting(meeting.id);
    notify(req, updated, next);
    res.json(updated);
  } catch (err) {
    console.error('Ошибка изменения встречи:', err.message);
    res.status(500).json({ error: 'Не удалось выполнить действие' });
  }
}

router.post('/:id/accept', (req, res) => change(req, res, 'accept'));
router.post('/:id/decline', (req, res) => change(req, res, 'decline'));
router.post('/:id/cancel', (req, res) => change(req, res, 'cancel'));

module.exports = router;