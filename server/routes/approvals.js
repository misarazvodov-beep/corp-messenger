const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { syncUserPresence } = require('../presence');

const router = express.Router();
router.use(requireAuth);

const TYPES = ['vacation', 'day_off', 'business_trip', 'purchase', 'access', 'other'];

function cleanDate(val) {
  const s = String(val || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

const APPROVAL_SELECT = `
  SELECT a.id, a.type, a.title, a.description, a.amount, a.date_from, a.date_to,
         a.requester_id, a.approver_id, a.room_id, a.status, a.decision_comment,
         a.decided_at, a.created_at, a.updated_at,
         req.name AS requester_name, req.avatar_url AS requester_avatar,
         req.department AS requester_department, req.position AS requester_position,
         app.name AS approver_name, app.avatar_url AS approver_avatar,
         app.department AS approver_department, app.position AS approver_position,
         CASE WHEN r.type = 'direct'
           THEN (SELECT u2.name FROM room_members rm2 JOIN users u2 ON u2.id = rm2.user_id WHERE rm2.room_id = r.id AND rm2.user_id <> $1 LIMIT 1)
           ELSE r.name
         END AS room_name
  FROM approvals a
  JOIN users req ON req.id = a.requester_id
  JOIN users app ON app.id = a.approver_id
  LEFT JOIN rooms r ON r.id = a.room_id
`;

// Список заявок на согласование (где я инициатор, согласующий или участник связанного чата)
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `${APPROVAL_SELECT}
       WHERE a.requester_id = $1
          OR a.approver_id = $1
          OR (a.room_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM room_members rm WHERE rm.room_id = a.room_id AND rm.user_id = $1
          ))
       ORDER BY a.id DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка согласований:', err.message);
    res.status(500).json({ error: 'Не удалось загрузить заявки' });
  }
});

// Получить одну заявку (для карточки в чате)
router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Некорректный ID заявки' });

    const result = await pool.query(
      `${APPROVAL_SELECT}
       WHERE a.id = $2
         AND (
           a.requester_id = $1
           OR a.approver_id = $1
           OR (a.room_id IS NOT NULL AND EXISTS (
             SELECT 1 FROM room_members rm WHERE rm.room_id = a.room_id AND rm.user_id = $1
           ))
         )`,
      [req.user.id, id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Заявка не найдена' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Ошибка получения заявки:', err.message);
    res.status(500).json({ error: 'Не удалось загрузить заявку' });
  }
});

// Создать заявку на согласование
router.post('/', async (req, res) => {
  try {
    const type = TYPES.includes(req.body.type) ? req.body.type : 'other';
    const title = String(req.body.title || '').trim().slice(0, 180);
    const description = String(req.body.description || '').trim().slice(0, 2000) || null;
    const amount = String(req.body.amount || '').trim().slice(0, 80) || null;
    const dateFrom = cleanDate(req.body.dateFrom);
    const dateTo = cleanDate(req.body.dateTo);
    const approverId = Number(req.body.approverId);
    let roomId = req.body.roomId ? Number(req.body.roomId) : null;
    const postToDirect = Boolean(req.body.postToDirect);

    if (title.length < 3) {
      return res.status(400).json({ error: 'Укажите тему заявки (от 3 символов)' });
    }
    if (!Number.isInteger(approverId) || approverId <= 0) {
      return res.status(400).json({ error: 'Выберите согласующего руководителя или коллегу' });
    }

    const approverRes = await pool.query(
      `SELECT id, name FROM users WHERE id = $1 AND registered = TRUE`,
      [approverId]
    );
    if (approverRes.rowCount === 0) {
      return res.status(400).json({ error: 'Согласующий сотрудник не найден' });
    }

    if (roomId) {
      const mem = await pool.query(
        'SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2',
        [roomId, req.user.id]
      );
      if (mem.rowCount === 0) roomId = null;
    } else if (postToDirect && approverId !== req.user.id) {
      // Найти или создать личный чат с согласующим, чтобы карточка сразу пришла в переписку
      const existing = await pool.query(
        `SELECT r.id FROM rooms r
         JOIN room_members a ON a.room_id = r.id AND a.user_id = $1
         JOIN room_members b ON b.room_id = r.id AND b.user_id = $2
         WHERE r.type = 'direct'
         LIMIT 1`,
        [req.user.id, approverId]
      );
      if (existing.rowCount > 0) {
        roomId = existing.rows[0].id;
      } else {
        const createdRoom = await pool.query(`INSERT INTO rooms (type) VALUES ('direct') RETURNING id`);
        roomId = createdRoom.rows[0].id;
        await pool.query(
          `INSERT INTO room_members (room_id, user_id) VALUES ($1, $2), ($1, $3)`,
          [roomId, req.user.id, approverId]
        );
        const io = req.app.get('io');
        if (io) {
          io.in('user:' + req.user.id).socketsJoin('room:' + roomId);
          io.in('user:' + approverId).socketsJoin('room:' + roomId);
          io.to('user:' + req.user.id).emit('rooms-changed');
          io.to('user:' + approverId).emit('rooms-changed');
        }
      }
    }

    const inserted = await pool.query(
      `INSERT INTO approvals (type, title, description, amount, date_from, date_to, requester_id, approver_id, room_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [type, title, description, amount, dateFrom, dateTo, req.user.id, approverId, roomId]
    );
    const approvalId = inserted.rows[0].id;

    const full = await pool.query(`${APPROVAL_SELECT} WHERE a.id = $2`, [req.user.id, approvalId]);
    const approval = full.rows[0];
    const io = req.app.get('io');

    // Если привязана к чату — публикуем интерактивную карточку в чат
    if (roomId) {
      const msgText = `📋 Заявка на согласование: ${title}`;
      const savedMsg = await pool.query(
        `INSERT INTO messages (room_id, user_id, text, approval_id)
         VALUES ($1, $2, $3, $4)
         RETURNING id, created_at`,
        [roomId, req.user.id, msgText, approvalId]
      );
      if (io && savedMsg.rows[0]) {
        const author = await pool.query('SELECT name, avatar_url, position FROM users WHERE id = $1', [req.user.id]);
        const au = author.rows[0] || { name: 'Сотрудник', avatar_url: null, position: null };
        io.to('room:' + roomId).emit('new-message', {
          id: savedMsg.rows[0].id,
          room_id: roomId,
          user_id: req.user.id,
          user_name: au.name,
          user_avatar: au.avatar_url || null,
          user_position: au.position || null,
          text: msgText,
          approval_id: approvalId,
          approval,
          reactions: [],
          created_at: savedMsg.rows[0].created_at,
        });
      }
    }

    if (io) {
      io.to('user:' + req.user.id).emit('approval-updated', approval);
      io.to('user:' + approverId).emit('approval-updated', approval);
      if (roomId) io.to('room:' + roomId).emit('approval-updated', approval);
    }

    res.status(201).json(approval);
  } catch (err) {
    console.error('Ошибка создания заявки:', err.message);
    res.status(500).json({ error: 'Не удалось создать заявку' });
  }
});

// Принять решение по заявке (approve / reject / cancel)
router.post('/:id/decision', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Некорректный ID заявки' });

    const action = String(req.body.action || '').trim();
    const comment = String(req.body.comment || '').trim().slice(0, 600) || null;
    const ACTION_TO_STATUS = { approve: 'approved', reject: 'rejected', cancel: 'cancelled' };
    const nextStatus = ACTION_TO_STATUS[action];
    if (!nextStatus) {
      return res.status(400).json({ error: 'Неизвестное действие' });
    }

    const existingRes = await pool.query(
      `SELECT id, type, title, date_from, date_to, requester_id, approver_id, room_id, status
       FROM approvals WHERE id = $1`,
      [id]
    );
    if (existingRes.rowCount === 0) {
      return res.status(404).json({ error: 'Заявка не найдена' });
    }
    const existing = existingRes.rows[0];

    if (existing.status !== 'pending') {
      return res.status(400).json({ error: 'Решение по этой заявке уже принято' });
    }

    if ((action === 'approve' || action === 'reject') && Number(existing.approver_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Принять решение может только назначенный согласующий' });
    }
    if (action === 'cancel' && Number(existing.requester_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Отозвать заявку может только её автор' });
    }

    await pool.query(
      `UPDATE approvals
       SET status = $1, decision_comment = $2, decided_at = NOW(), updated_at = NOW()
       WHERE id = $3`,
      [nextStatus, comment, id]
    );

    const io = req.app.get('io');

    // Автообновление статуса сотрудника при одобрении отпуска/отгула/командировки
    if (action === 'approve' && ['vacation', 'day_off', 'business_trip'].includes(existing.type) && existing.date_from) {
      await syncUserPresence(existing.requester_id, io);
    }

    const full = await pool.query(`${APPROVAL_SELECT} WHERE a.id = $2`, [req.user.id, id]);
    const approval = full.rows[0];

    if (io) {
      io.to('user:' + existing.requester_id).emit('approval-updated', approval);
      io.to('user:' + existing.approver_id).emit('approval-updated', approval);
      if (existing.room_id) io.to('room:' + existing.room_id).emit('approval-updated', approval);
    }

    res.json(approval);
  } catch (err) {
    console.error('Ошибка решения по заявке:', err.message);
    res.status(500).json({ error: 'Не удалось обновить статус заявки' });
  }
});

module.exports = router;
