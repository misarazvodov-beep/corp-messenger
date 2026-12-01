const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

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
    const r = await pool.query(
      'SELECT id, email, name, avatar_url, department, position FROM users WHERE id = $1',
      [req.user.id]
    );
    res.json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Не удалось получить профиль' });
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