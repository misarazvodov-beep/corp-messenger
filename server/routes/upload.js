const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const IMAGES = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
const DOCUMENTS = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.odt', '.ods', '.txt', '.csv', '.rtf', '.zip',
];
const VIDEOS = ['.mp4', '.mov', '.webm', '.m4v'];
const ALLOWED = [...IMAGES, ...VIDEOS, ...DOCUMENTS];

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', '..', 'uploads'),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, crypto.randomBytes(12).toString('hex') + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, ALLOWED.includes(ext));
  },
});

// Загрузка файла: возвращает ссылку, имя и признак "это картинка"
router.post('/upload', requireAuth, (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Файл больше 50 МБ' });
    }
    if (err) {
      return res.status(500).json({ error: 'Не удалось загрузить файл' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Этот тип файла отправлять нельзя' });
    }

    // Русские имена файлов приходят в искажённом виде, возвращаем нормальный
    const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 150);
    const ext = path.extname(req.file.filename).toLowerCase();

    res.json({
      url: '/uploads/' + req.file.filename,
      name,
      isImage: IMAGES.includes(ext),
    });
  });
});

module.exports = router;