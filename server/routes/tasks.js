const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const STATUSES = ['backlog', 'todo', 'in_progress', 'review', 'done'];
const PRIORITIES = ['low', 'normal', 'high', 'critical'];
const COLORS = ['auto', 'red', 'amber', 'blue', 'purple', 'teal', 'slate'];
const BOARD_SCOPES = ['personal', 'team'];
const METRIC_FORMATS = ['number', 'percent', 'decimal'];
const METRIC_TONES = ['default', 'blue', 'green', 'amber', 'red'];

function sanitizeChecklist(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => ({
      id: String((item && item.id) || `sub-${idx + 1}`).slice(0, 40),
      text: String((item && item.text) || '').trim().slice(0, 200),
      done: Boolean(item && item.done),
    }))
    .filter((item) => item.text.length > 0)
    .slice(0, 30);
}

function sanitizeMetricsConfig(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const name = String(item.name || '').trim().slice(0, 60);
      const formula = String(item.formula || '').trim().slice(0, 240);
      if (!name || !formula) return null;
      return {
        id: String(item.id || `m-${idx + 1}`).slice(0, 48),
        name,
        formula: formula.startsWith('=') ? formula : '=' + formula,
        format: METRIC_FORMATS.includes(item.format) ? item.format : 'number',
        tone: METRIC_TONES.includes(item.tone) ? item.tone : 'default',
      };
    })
    .filter(Boolean)
    .slice(0, 16);
}

// ---------- Канбан-доски (личные и командные) и настройки метрик ----------

router.get('/boards', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.id, b.name, b.description, b.scope, b.owner_id, b.metrics_config, b.created_at, b.updated_at,
              u.name AS owner_name,
              COALESCE((
                SELECT array_agg(tbm.user_id) FROM task_board_members tbm WHERE tbm.board_id = b.id
              ), ARRAY[]::int[]) AS member_ids
       FROM task_boards b
       JOIN users u ON u.id = b.owner_id
       WHERE b.owner_id = $1
          OR (b.scope = 'team' AND EXISTS (SELECT 1 FROM task_board_members tbm WHERE tbm.board_id = b.id AND tbm.user_id = $1))
       ORDER BY (b.scope = 'team') DESC, b.id ASC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка досок:', err.message);
    res.status(500).json({ error: 'Не удалось загрузить доски задач' });
  }
});

router.post('/boards', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim().slice(0, 120);
    const description = String(req.body.description || '').trim().slice(0, 500) || null;
    const scope = BOARD_SCOPES.includes(req.body.scope) ? req.body.scope : 'team';
    const rawMembers = Array.isArray(req.body.memberIds) ? req.body.memberIds : [];
    const memberIds = scope === 'personal'
      ? [req.user.id]
      : [...new Set([req.user.id, ...rawMembers.map(Number).filter((n) => Number.isInteger(n) && n > 0)])];

    if (name.length < 2) {
      return res.status(400).json({ error: 'Название доски должно быть не короче 2 символов' });
    }

    const defaultMetrics = [
      { id: 'm-total', name: 'Всего задач', formula: '=TOTAL', format: 'number', tone: 'blue' },
      { id: 'm-done-pct', name: 'Выполнение', formula: '=PCT(DONE, TOTAL)', format: 'percent', tone: 'green' },
      { id: 'm-blocked', name: 'В стопе', formula: '=BLOCKED', format: 'number', tone: 'red' },
    ];
    const metricsConfig = req.body.metricsConfig !== undefined
      ? sanitizeMetricsConfig(req.body.metricsConfig)
      : defaultMetrics;

    const created = await pool.query(
      `INSERT INTO task_boards (name, description, scope, owner_id, metrics_config)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, name, description, scope, owner_id, metrics_config, created_at, updated_at`,
      [name, description, scope, req.user.id, JSON.stringify(metricsConfig)]
    );
    const board = created.rows[0];

    for (const uid of memberIds) {
      await pool.query(
        `INSERT INTO task_board_members (board_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [board.id, uid]
      );
    }

    const ownerRes = await pool.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
    const full = {
      ...board,
      owner_name: ownerRes.rows[0] ? ownerRes.rows[0].name : 'Сотрудник',
      member_ids: memberIds,
    };

    const io = req.app.get('io');
    if (io) io.emit('board-updated', { event: 'created', board: full, byUserId: req.user.id });
    res.status(201).json(full);
  } catch (err) {
    console.error('Ошибка создания доски:', err.message);
    res.status(500).json({ error: 'Не удалось создать доску' });
  }
});

router.patch('/boards/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Некорректный ID доски' });

    const existingRes = await pool.query(
      `SELECT b.*, EXISTS (SELECT 1 FROM task_board_members tbm WHERE tbm.board_id = b.id AND tbm.user_id = $2) AS is_member
       FROM task_boards b WHERE b.id = $1`,
      [id, req.user.id]
    );
    const cur = existingRes.rows[0];
    if (!cur) return res.status(404).json({ error: 'Доска не найдена' });

    const canAccess = Number(cur.owner_id) === Number(req.user.id) || (cur.scope === 'team' && cur.is_member);
    if (!canAccess) {
      return res.status(403).json({ error: 'Нет прав на изменение этой доски' });
    }

    const name = req.body.name !== undefined ? String(req.body.name || '').trim().slice(0, 120) : cur.name;
    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Название доски должно быть не короче 2 символов' });
    }
    const description = req.body.description !== undefined
      ? (String(req.body.description || '').trim().slice(0, 500) || null)
      : cur.description;
    const scope = req.body.scope !== undefined && BOARD_SCOPES.includes(req.body.scope)
      ? req.body.scope
      : cur.scope;
    const metricsConfig = req.body.metricsConfig !== undefined
      ? sanitizeMetricsConfig(req.body.metricsConfig)
      : (Array.isArray(cur.metrics_config) ? cur.metrics_config : []);

    const updated = await pool.query(
      `UPDATE task_boards
       SET name = $1, description = $2, scope = $3, metrics_config = $4::jsonb, updated_at = NOW()
       WHERE id = $5
       RETURNING id, name, description, scope, owner_id, metrics_config, created_at, updated_at`,
      [name, description, scope, JSON.stringify(metricsConfig), id]
    );
    const board = updated.rows[0];

    let memberIds = null;
    if (Array.isArray(req.body.memberIds)) {
      memberIds = scope === 'personal'
        ? [cur.owner_id]
        : [...new Set([cur.owner_id, ...req.body.memberIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)])];
      await pool.query('DELETE FROM task_board_members WHERE board_id = $1', [id]);
      for (const uid of memberIds) {
        await pool.query(
          `INSERT INTO task_board_members (board_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, uid]
        );
      }
    } else {
      const mRes = await pool.query('SELECT user_id FROM task_board_members WHERE board_id = $1', [id]);
      memberIds = mRes.rows.map((r) => Number(r.user_id));
    }

    const ownerRes = await pool.query('SELECT name FROM users WHERE id = $1', [board.owner_id]);
    const full = {
      ...board,
      owner_name: ownerRes.rows[0] ? ownerRes.rows[0].name : 'Сотрудник',
      member_ids: memberIds,
    };

    const io = req.app.get('io');
    if (io) io.emit('board-updated', { event: 'updated', board: full, byUserId: req.user.id });
    res.json(full);
  } catch (err) {
    console.error('Ошибка обновления доски:', err.message);
    res.status(500).json({ error: 'Не удалось обновить доску' });
  }
});

router.delete('/boards/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Некорректный ID доски' });

    const del = await pool.query(
      'DELETE FROM task_boards WHERE id = $1 AND owner_id = $2 RETURNING id',
      [id, req.user.id]
    );
    if (del.rowCount === 0) {
      return res.status(403).json({ error: 'Удалить доску может только её владелец' });
    }
    const io = req.app.get('io');
    if (io) io.emit('board-updated', { event: 'deleted', boardId: id, byUserId: req.user.id });
    res.json({ ok: true });
  } catch (err) {
    console.error('Ошибка удаления доски:', err.message);
    res.status(500).json({ error: 'Не удалось удалить доску' });
  }
});

// ---------- Задачи ----------

// Список задач сотрудника, его чатов и его досок
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT t.*, c.name AS creator_name, a.name AS assignee_name, a.department AS assignee_department,
              r.name AS room_name, b.title AS blocked_by_title, tb.name AS board_name
       FROM tasks t
       JOIN users c ON c.id = t.creator_id
       LEFT JOIN users a ON a.id = t.assignee_id
       LEFT JOIN rooms r ON r.id = t.room_id
       LEFT JOIN tasks b ON b.id = t.blocked_by_task_id
       LEFT JOIN task_boards tb ON tb.id = t.board_id
       WHERE t.creator_id = $1 OR t.assignee_id = $1
          OR EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = t.room_id AND rm.user_id = $1)
          OR EXISTS (
            SELECT 1 FROM task_boards bacc
            LEFT JOIN task_board_members tbm ON tbm.board_id = bacc.id AND tbm.user_id = $1
            WHERE bacc.id = t.board_id AND (bacc.owner_id = $1 OR (bacc.scope = 'team' AND tbm.user_id = $1))
          )
       ORDER BY t.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Ошибка списка задач:', err.message);
    res.status(500).json({ error: 'Не удалось получить задачи' });
  }
});

// Создать задачу (в том числе из сообщения чата или на конкретной доске)
router.post('/', async (req, res) => {
  try {
    const title = String(req.body.title || '').trim().slice(0, 200);
    const description = String(req.body.description || '').trim().slice(0, 1500) || null;
    const status = STATUSES.includes(req.body.status) ? req.body.status : 'todo';
    const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : 'normal';
    const roomId = req.body.roomId ? Number(req.body.roomId) : null;
    const boardId = req.body.boardId ? Number(req.body.boardId) : 1;
    const sourceMessageId = req.body.sourceMessageId ? Number(req.body.sourceMessageId) : null;
    const assigneeId = req.body.assigneeId ? Number(req.body.assigneeId) : req.user.id;
    const dueDate = req.body.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dueDate) ? req.body.dueDate : null;
    const isBlocked = Boolean(req.body.isBlocked);
    const blockedReason = isBlocked ? (String(req.body.blockedReason || '').trim().slice(0, 300) || null) : null;
    const blockedByTaskId = isBlocked && req.body.blockedByTaskId ? Number(req.body.blockedByTaskId) : null;
    const colorTag = COLORS.includes(req.body.colorTag) ? req.body.colorTag : 'auto';
    const checklist = sanitizeChecklist(req.body.checklist);

    if (title.length < 2) {
      return res.status(400).json({ error: 'Укажите название задачи' });
    }

    if (roomId) {
      const mem = await pool.query('SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2', [roomId, req.user.id]);
      if (mem.rowCount === 0) {
        return res.status(403).json({ error: 'Нет доступа к этому чату' });
      }
    }

    const created = await pool.query(
      `INSERT INTO tasks (title, description, status, priority, room_id, board_id, source_message_id, creator_id, assignee_id, due_date, is_blocked, blocked_reason, blocked_by_task_id, color_tag, checklist)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb) RETURNING *`,
      [
        title,
        description,
        status,
        priority,
        roomId,
        boardId,
        sourceMessageId,
        req.user.id,
        assigneeId,
        dueDate,
        isBlocked,
        blockedReason,
        blockedByTaskId,
        colorTag,
        JSON.stringify(checklist),
      ]
    );

    const task = created.rows[0];
    const io = req.app.get('io');
    if (io) {
      io.emit('task-updated', { event: 'created', task, byUserId: req.user.id });
    }
    res.json(task);
  } catch (err) {
    console.error('Ошибка создания задачи:', err.message);
    res.status(500).json({ error: 'Не удалось создать задачу' });
  }
});

// Обновить этап, приоритет, стоп-статус, цвет, чек-лист, доску или описание задачи
router.patch('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    const cur = existing.rows[0];
    if (!cur) return res.status(404).json({ error: 'Задача не найдена' });

    const title = req.body.title !== undefined ? String(req.body.title || '').trim().slice(0, 200) : cur.title;
    if (!title || title.length < 2) {
      return res.status(400).json({ error: 'Название задачи не должно быть короче 2 символов' });
    }

    const description =
      req.body.description !== undefined ? String(req.body.description || '').trim().slice(0, 1500) || null : cur.description;
    const status = STATUSES.includes(req.body.status) ? req.body.status : cur.status;
    const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : cur.priority;
    const assigneeId =
      req.body.assigneeId !== undefined ? (req.body.assigneeId ? Number(req.body.assigneeId) : null) : cur.assignee_id;
    const roomId =
      req.body.roomId !== undefined ? (req.body.roomId ? Number(req.body.roomId) : null) : cur.room_id;
    const boardId =
      req.body.boardId !== undefined ? (req.body.boardId ? Number(req.body.boardId) : null) : (cur.board_id || 1);
    const dueDate =
      req.body.dueDate !== undefined
        ? req.body.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dueDate)
          ? req.body.dueDate
          : null
        : cur.due_date;

    const isBlocked = req.body.isBlocked !== undefined ? Boolean(req.body.isBlocked) : Boolean(cur.is_blocked);
    const blockedReason = isBlocked
      ? req.body.blockedReason !== undefined
        ? String(req.body.blockedReason || '').trim().slice(0, 300) || null
        : cur.blocked_reason
      : null;
    const blockedByTaskId = isBlocked
      ? req.body.blockedByTaskId !== undefined
        ? req.body.blockedByTaskId && Number(req.body.blockedByTaskId) !== id
          ? Number(req.body.blockedByTaskId)
          : null
        : cur.blocked_by_task_id
      : null;

    const colorTag =
      req.body.colorTag !== undefined && COLORS.includes(req.body.colorTag)
        ? req.body.colorTag
        : cur.color_tag || 'auto';

    const checklist =
      req.body.checklist !== undefined
        ? sanitizeChecklist(req.body.checklist)
        : Array.isArray(cur.checklist)
          ? cur.checklist
          : [];

    const updated = await pool.query(
      `UPDATE tasks
       SET title = $1, description = $2, status = $3, priority = $4, assignee_id = $5, due_date = $6,
           room_id = $7, board_id = $8, is_blocked = $9, blocked_reason = $10, blocked_by_task_id = $11, color_tag = $12,
           checklist = $13::jsonb, updated_at = NOW()
       WHERE id = $14 RETURNING *`,
      [
        title,
        description,
        status,
        priority,
        assigneeId,
        dueDate,
        roomId,
        boardId,
        isBlocked,
        blockedReason,
        blockedByTaskId,
        colorTag,
        JSON.stringify(checklist),
        id,
      ]
    );

    const task = updated.rows[0];
    const io = req.app.get('io');
    if (io) {
      io.emit('task-updated', { event: 'updated', task, byUserId: req.user.id });
    }
    res.json(task);
  } catch (err) {
    console.error('Ошибка обновления задачи:', err.message);
    res.status(500).json({ error: 'Не удалось обновить задачу' });
  }
});

// Удалить задачу (только автор)
router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const del = await pool.query('DELETE FROM tasks WHERE id = $1 AND creator_id = $2 RETURNING id', [id, req.user.id]);
    if (del.rowCount === 0) {
      return res.status(403).json({ error: 'Удалить задачу может только её автор' });
    }
    const io = req.app.get('io');
    if (io) {
      io.emit('task-updated', { event: 'deleted', taskId: id, byUserId: req.user.id });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Ошибка удаления задачи:', err.message);
    res.status(500).json({ error: 'Не удалось удалить задачу' });
  }
});

module.exports = router;
