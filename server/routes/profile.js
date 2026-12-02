const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const {
  VALID_STATUSES,
  sanitizeFolders,
  normalizeWorkTime,
  normalizeWorkDays,
  syncUserPresence,
} = require('../presence');

const router = express.Router();
router.use(requireAuth);

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };

const upload = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, '..', '..', 'uploads'),
    filename: (req, file, cb) =>
      cb(null, 'avatar-' + crypto.randomBytes(10).toString('hex') + EXT[file.mimetype]),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, Boolean(EXT[file.mimetype])),
});

router.get('/me', async (req, res) => {
  try {
    const synced = await syncUserPresence(req.user.id, req.app.get('io'));
    if (!synced) return res.json({});
    res.json({
      id: synced.id,
      email: synced.email,
      name: synced.name,
      avatar_url: synced.avatar_url,
      department: synced.department,
      position: synced.position,
      about: synced.about,
      presence_status: synced.presence_status,
      status_text: synced.status_text,
      work_start: normalizeWorkTime(synced.work_start, '09:00'),
      work_end: normalizeWorkTime(synced.work_end, '18:00'),
      work_days: normalizeWorkDays(synced.work_days),
      auto_schedule: synced.auto_schedule !== false,
      auto_leave_active: Boolean(synced.auto_leave_active),
      chat_folders: sanitizeFolders(synced.chat_folders),
    });
  } catch (err) {
    console.error('Ошибка получения профиля:', err.message);
    res.status(500).json({ error: 'Не удалось получить профиль' });
  }
});

router.put('/me', async (req, res) => {
  try {
    const current = await pool.query(
      `SELECT id, email, name, avatar_url, department, position, about, presence_status, status_text,
              work_start, work_end, work_days, auto_schedule, logged_out, auto_leave_active, chat_folders
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    const cur = current.rows[0];
    if (!cur) return res.status(404).json({ error: 'Пользователь не найден' });

    const name = String(req.body.name || cur.name || '').trim().slice(0, 100);
    const department = String(req.body.department !== undefined ? req.body.department : cur.department || '').trim().slice(0, 50) || null;
    const position = String(req.body.position !== undefined ? req.body.position : cur.position || '').trim().slice(0, 100) || null;
    const about = String(req.body.about !== undefined ? req.body.about : cur.about || '').trim().slice(0, 500) || null;
    const presenceStatus = VALID_STATUSES.includes(req.body.presence_status)
      ? req.body.presence_status
      : (cur.presence_status || 'available');
    const statusText = req.body.status_text !== undefined
      ? (String(req.body.status_text || '').trim().slice(0, 120) || null)
      : cur.status_text;

    const workStart = req.body.work_start !== undefined
      ? normalizeWorkTime(req.body.work_start, '09:00')
      : normalizeWorkTime(cur.work_start, '09:00');
    const workEnd = req.body.work_end !== undefined
      ? normalizeWorkTime(req.body.work_end, '18:00')
      : normalizeWorkTime(cur.work_end, '18:00');
    const workDays = req.body.work_days !== undefined
      ? normalizeWorkDays(req.body.work_days)
      : normalizeWorkDays(cur.work_days);
    const autoSchedule = req.body.auto_schedule !== undefined
      ? Boolean(req.body.auto_schedule)
      : cur.auto_schedule !== false;

    if (name.length < 2) {
      return res.status(400).json({ error: 'Имя должно быть не короче 2 символов' });
    }

    const updated = await pool.query(
      `UPDATE users
       SET name = $1, department = $2, position = $3, about = $4, presence_status = $5, status_text = $6,
           work_start = $7, work_end = $8, work_days = $9::jsonb, auto_schedule = $10
       WHERE id = $11
       RETURNING id, email, name, avatar_url, department, position, about, presence_status, status_text,
                 work_start, work_end, work_days, auto_schedule, auto_leave_active, chat_folders`,
      [
        name,
        department,
        position,
        about,
        presenceStatus,
        statusText,
        workStart,
        workEnd,
        JSON.stringify(workDays),
        autoSchedule,
        req.user.id,
      ]
    );

    const io = req.app.get('io');
    const preserveManualOffWork = req.body.presence_status === 'off_work';
    const synced = await syncUserPresence(req.user.id, io, { preserveManualOffWork });
    const user = synced || updated.rows[0];

    if (io) {
      io.emit('profile-updated', {
        userId: req.user.id,
        name: user.name,
        department: user.department,
        position: user.position,
        about: user.about,
        avatar_url: user.avatar_url,
        presence_status: user.presence_status,
        status_text: user.status_text,
        work_start: user.work_start,
        work_end: user.work_end,
        work_days: user.work_days,
        auto_schedule: user.auto_schedule,
      });
    }
    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      avatar_url: user.avatar_url,
      department: user.department,
      position: user.position,
      about: user.about,
      presence_status: user.presence_status,
      status_text: user.status_text,
      work_start: normalizeWorkTime(user.work_start, '09:00'),
      work_end: normalizeWorkTime(user.work_end, '18:00'),
      work_days: normalizeWorkDays(user.work_days),
      auto_schedule: user.auto_schedule !== false,
      auto_leave_active: Boolean(user.auto_leave_active),
      chat_folders: sanitizeFolders(user.chat_folders),
    });
  } catch (err) {
    console.error('Ошибка обновления профиля:', err.message);
    res.status(500).json({ error: 'Не удалось обновить профиль' });
  }
});

// Тестовый/ручной пересчёт автостатуса (поддерживает необязательные now/today для проверки переходов отпуска/графика)
router.post('/sync-presence', async (req, res) => {
  try {
    const io = req.app.get('io');
    const opts = {};
    if (req.body && req.body.now) {
      const parsed = new Date(req.body.now);
      if (!isNaN(parsed)) opts.now = parsed;
    }
    if (req.body && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.today || ''))) {
      opts.today = String(req.body.today);
    }
    const synced = await syncUserPresence(req.user.id, io, opts);
    res.json({
      presence_status: synced ? synced.presence_status : 'available',
      status_text: synced ? synced.status_text : null,
      auto_leave_active: Boolean(synced && synced.auto_leave_active),
    });
  } catch (err) {
    console.error('Ошибка синхронизации статуса:', err.message);
    res.status(500).json({ error: 'Не удалось синхронизировать статус' });
  }
});

router.post('/avatar', (req, res) => {
  upload.single('avatar')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: 'Фото больше 5 МБ или не загрузилось' });
    if (!req.file) return res.status(400).json({ error: 'Нужна картинка: JPG, PNG, WEBP или GIF' });
    try {
      const url = '/uploads/' + req.file.filename;
      await pool.query('UPDATE users SET avatar_url = $1 WHERE id = $2', [url, req.user.id]);
      const io = req.app.get('io');
      if (io) io.emit('profile-updated', { userId: req.user.id, avatar_url: url });
      res.json({ avatar_url: url });
    } catch (e) {
      console.error('Ошибка фото профиля:', e.message);
      res.status(500).json({ error: 'Не удалось сохранить фото' });
    }
  });
});

module.exports = router;