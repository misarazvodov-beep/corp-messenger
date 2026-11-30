const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const meetings = require('./meetings');

const router = express.Router();
router.use(requireAuth);

// Ответ участника: принять или отклонить
async function respond(req, res, status) {
  try {
    const id = Number(req.params.id);
    const meeting = await meetings.getMeeting(id);
    if (!meeting) return res.status(404).json({ error: 'Встреча не найдена' });

    if (meeting.status === 'cancelled') {
      return res.status(400).json({ error: 'Встреча отменена' });
    }
    if (new Date(meeting.starts_at) < new Date()) {
      return res.status(400).json({ error: 'Встреча уже прошла' });
    }

    const me = meeting.guests.find((g) => g.id === req.user.id);
    if (!me) return res.status(403).json({ error: 'Вы не приглашены на эту встречу' });
    if (me.status !== 'pending') {
      return res.status(400).json({ error: 'Вы уже ответили на это приглашение' });
    }

    await pool.query(
      'UPDATE meeting_guests SET status = $1 WHERE meeting_id = $2 AND user_id = $3',
      [status, id, req.user.id]
    );

    const updated = await meetings.getMeeting(id);
    meetings.notify(req, updated, status);
    res.json(updated);
  } catch (err) {
    console.error('Ошибка ответа на встречу:', err.message);
    res.status(500).json({ error: 'Не удалось выполнить действие' });
  }
}

router.post('/:id/accept', (req, res) => respond(req, res, 'accepted'));
router.post('/:id/decline', (req, res) => respond(req, res, 'declined'));

// Отмена: организатор отменяет всю встречу, участник отказывается за себя
router.post('/:id/cancel', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const meeting = await meetings.getMeeting(id);
    if (!meeting) return res.status(404).json({ error: 'Встреча не найдена' });

    if (meeting.status === 'cancelled') {
      return res.status(400).json({ error: 'Встреча уже отменена' });
    }
    if (new Date(meeting.starts_at) < new Date()) {
      return res.status(400).json({ error: 'Встреча уже прошла' });
    }

    if (meeting.organizer_id === req.user.id) {
      await pool.query("UPDATE meetings SET status = 'cancelled', updated_at = NOW() WHERE id = $1", [id]);
      const updated = await meetings.getMeeting(id);
      meetings.notify(req, updated, 'cancelled');
      return res.json(updated);
    }

    const me = meeting.guests.find((g) => g.id === req.user.id);
    if (!me || me.status !== 'accepted') {
      return res.status(400).json({ error: 'Сейчас это действие недоступно' });
    }

    await pool.query(
      "UPDATE meeting_guests SET status = 'declined' WHERE meeting_id = $1 AND user_id = $2",
      [id, req.user.id]
    );
    const updated = await meetings.getMeeting(id);
    meetings.notify(req, updated, 'declined');
    res.json(updated);
  } catch (err) {
    console.error('Ошибка отмены встречи:', err.message);
    res.status(500).json({ error: 'Не удалось выполнить действие' });
  }
});

module.exports = router;