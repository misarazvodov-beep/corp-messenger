const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

async function isMember(roomId, userId) {
  const r = await pool.query(
    'SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2',
    [roomId, userId]
  );
  return r.rowCount > 0;
}

// Опрос целиком: варианты, голоса, мои голоса и имена (если не анонимный)
async function getPoll(id, userId) {
  const p = await pool.query(
    `SELECT p.id, p.room_id, p.created_by, p.question, p.multiple, p.anonymous, p.closed,
            u.name AS author
     FROM polls p JOIN users u ON u.id = p.created_by WHERE p.id = $1`,
    [id]
  );
  const poll = p.rows[0];
  if (!poll) return null;

  const o = await pool.query(
    `SELECT o.id, o.text, COUNT(v.user_id)::int AS votes,
            COALESCE(BOOL_OR(v.user_id = $2), FALSE) AS mine
     FROM poll_options o LEFT JOIN poll_votes v ON v.option_id = o.id
     WHERE o.poll_id = $1 GROUP BY o.id ORDER BY o.position`,
    [id, userId]
  );
  poll.options = o.rows;
  poll.options.forEach((x) => {
    x.voters = [];
  });

  const t = await pool.query(
    'SELECT COUNT(DISTINCT user_id)::int AS n FROM poll_votes WHERE poll_id = $1',
    [id]
  );
  poll.total_voters = t.rows[0].n;

  if (!poll.anonymous) {
    const v = await pool.query(
      `SELECT v.option_id, u.name FROM poll_votes v JOIN users u ON u.id = v.user_id
       WHERE v.poll_id = $1 ORDER BY v.created_at`,
      [id]
    );
    v.rows.forEach((row) => {
      const opt = poll.options.find((x) => x.id === row.option_id);
      if (opt) opt.voters.push(row.name);
    });
  }
  return poll;
}

function signal(req, roomId, pollId) {
  const io = req.app.get('io');
  if (io) io.to('room:' + roomId).emit('poll-updated', { pollId, roomId });
}

// Все опросы чата
router.get('/', async (req, res) => {
  try {
    const roomId = Number(req.query.roomId);
    if (!(await isMember(roomId, req.user.id))) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    const ids = await pool.query('SELECT id FROM polls WHERE room_id = $1 ORDER BY id', [roomId]);
    const list = [];
    for (const row of ids.rows) list.push(await getPoll(row.id, req.user.id));
    res.json(list);
  } catch (err) {
    console.error('Ошибка списка опросов:', err.message);
    res.status(500).json({ error: 'Не удалось получить опросы' });
  }
});

// Один опрос (для обновления результатов)
router.get('/:id', async (req, res) => {
  try {
    const poll = await getPoll(Number(req.params.id), req.user.id);
    if (!poll) return res.status(404).json({ error: 'Опрос не найден' });
    if (!(await isMember(poll.room_id, req.user.id))) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    res.json(poll);
  } catch (err) {
    console.error('Ошибка опроса:', err.message);
    res.status(500).json({ error: 'Не удалось получить опрос' });
  }
});

// Создать опрос: он появляется в чате как сообщение
router.post('/', async (req, res) => {
  const client = await pool.connect();
  try {
    const roomId = Number(req.body.roomId);
    const question = String(req.body.question || '').trim();
    const options = (Array.isArray(req.body.options) ? req.body.options : [])
      .map((x) => String(x || '').trim())
      .filter(Boolean);

    if (!(await isMember(roomId, req.user.id))) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    if (question.length < 2 || question.length > 300) {
      return res.status(400).json({ error: 'Напишите вопрос' });
    }
    if (options.length < 2 || options.length > 10) {
      return res.status(400).json({ error: 'Нужно от 2 до 10 вариантов ответа' });
    }
    if (options.some((x) => x.length > 200)) {
      return res.status(400).json({ error: 'Вариант ответа слишком длинный' });
    }

    await client.query('BEGIN');
    const created = await client.query(
      `INSERT INTO polls (room_id, created_by, question, multiple, anonymous)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [roomId, req.user.id, question, Boolean(req.body.multiple), Boolean(req.body.anonymous)]
    );
    const pollId = created.rows[0].id;
    for (let i = 0; i < options.length; i++) {
      await client.query(
        'INSERT INTO poll_options (poll_id, text, position) VALUES ($1, $2, $3)',
        [pollId, options[i], i]
      );
    }
    const msg = await client.query(
      `INSERT INTO messages (room_id, user_id, text, poll_id)
       VALUES ($1, $2, $3, $4) RETURNING id, created_at`,
      [roomId, req.user.id, '\u{1F4CA} ' + question, pollId]
    );
    await client.query('COMMIT');

    const state = await getPoll(pollId, req.user.id);
    const author = await pool.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
    const message = {
      id: msg.rows[0].id,
      room_id: roomId,
      user_id: req.user.id,
      user_name: author.rows[0].name,
      text: '\u{1F4CA} ' + question,
      image_url: null,
      file_url: null,
      file_name: null,
      poll_id: pollId,
      poll: state,
      created_at: msg.rows[0].created_at,
    };

    const io = req.app.get('io');
    if (io) {
      const members = await pool.query('SELECT user_id FROM room_members WHERE room_id = $1', [roomId]);
      members.rows.forEach((m) => io.in('user:' + m.user_id).socketsJoin('room:' + roomId));
      io.to('room:' + roomId).emit('new-message', message);
    }
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Ошибка создания опроса:', err.message);
    res.status(500).json({ error: 'Не удалось создать опрос' });
  } finally {
    client.release();
  }
});

// Проголосовать, сменить или снять голос
router.post('/:id/vote', async (req, res) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    const found = await client.query('SELECT room_id, multiple, closed FROM polls WHERE id = $1', [id]);
    const poll = found.rows[0];
    if (!poll) return res.status(404).json({ error: 'Опрос не найден' });
    if (!(await isMember(poll.room_id, req.user.id))) {
      return res.status(403).json({ error: 'Это не ваш чат' });
    }
    if (poll.closed) return res.status(400).json({ error: 'Опрос завершён' });

    const ids = [...new Set((Array.isArray(req.body.optionIds) ? req.body.optionIds : []).map(Number))]
      .filter((n) => Number.isInteger(n));
    if (!poll.multiple && ids.length > 1) {
      return res.status(400).json({ error: 'В этом опросе можно выбрать один вариант' });
    }
    const valid = await client.query(
      'SELECT id FROM poll_options WHERE poll_id = $1 AND id = ANY($2::int[])',
      [id, ids]
    );
    if (valid.rowCount !== ids.length) {
      return res.status(400).json({ error: 'Такого варианта нет' });
    }

    await client.query('BEGIN');
    await client.query('DELETE FROM poll_votes WHERE poll_id = $1 AND user_id = $2', [id, req.user.id]);
    for (const optionId of ids) {
      await client.query(
        'INSERT INTO poll_votes (poll_id, option_id, user_id) VALUES ($1, $2, $3)',
        [id, optionId, req.user.id]
      );
    }
    await client.query('COMMIT');

    signal(req, poll.room_id, id);
    res.json(await getPoll(id, req.user.id));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Ошибка голосования:', err.message);
    res.status(500).json({ error: 'Не удалось проголосовать' });
  } finally {
    client.release();
  }
});

// Завершить опрос (только автор)
router.post('/:id/close', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const r = await pool.query(
      'UPDATE polls SET closed = TRUE WHERE id = $1 AND created_by = $2 RETURNING room_id',
      [id, req.user.id]
    );
    if (r.rowCount === 0) {
      return res.status(403).json({ error: 'Завершить опрос может только его автор' });
    }
    signal(req, r.rows[0].room_id, id);
    res.json(await getPoll(id, req.user.id));
  } catch (err) {
    console.error('Ошибка завершения опроса:', err.message);
    res.status(500).json({ error: 'Не удалось завершить опрос' });
  }
});

module.exports = router;