require('dotenv').config();

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'corp-messenger-dev-secret';
}

const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { checkConnection } = require('./db');
const { syncAllPresences } = require('./presence');
const setupChat = require('./sockets/chat');

const uploadsDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set('io', io);

const PORT = Number(process.env.PORT) || 3000;

// Чтобы сервер понимал данные в формате JSON
app.use(express.json());

// Вход по коду и работа с чатами
app.use('/api/auth', require('./routes/register'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/chat', require('./routes/upload'));
app.use('/api/chat', require('./routes/unread'));
app.use('/api/chat', require('./routes/rooms'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/meetings', require('./routes/meetings'));
app.use('/api/polls', require('./routes/polls'));
app.use('/api/meetings', require('./routes/meetings-actions'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/approvals', require('./routes/approvals'));

// Отдаём страницы из папки public
app.use(express.static(path.join(__dirname, '..', 'public'), { etag: false, lastModified: false, setHeaders: (res) => res.setHeader('Cache-Control', 'no-store') }));

// Отдаём загруженные картинки
app.use('/uploads', (req, res, next) => {
  const ext = path.extname(req.path).toLowerCase();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!['.jpg', '.jpeg', '.png', '.gif', '.webp', '.mp4', '.mov', '.webm', '.m4v'].includes(ext)) res.setHeader('Content-Disposition', 'attachment');
  next();
});
app.use('/uploads', express.static(uploadsDir));

// Проверка, что сервер жив
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Сообщения и статусы "в сети" в реальном времени
setupChat(io);
require('./sockets/actions')(io);
require('./sockets/pinme')(io);
require('./sockets/calls')(io);

server.listen(PORT, '0.0.0.0', async () => {
  console.log(`Сервер запущен: http://0.0.0.0:${PORT}`);

  try {
    await checkConnection();
    await syncAllPresences(io);
  } catch (err) {
    console.error('Не удалось подключиться к базе данных:', err.message);
  }

  setInterval(() => {
    syncAllPresences(io).catch(() => {});
  }, 60 * 1000);
});