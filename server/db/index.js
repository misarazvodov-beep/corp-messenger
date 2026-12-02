const { Pool } = require('pg');
const { createMockPool } = require('./mock');

const hasDbConfig = Boolean(process.env.DATABASE_URL || process.env.DB_HOST);
let mockPool = null;
let useMock = !hasDbConfig;

function getMockPool() {
  if (!mockPool) {
    mockPool = createMockPool();
  }
  return mockPool;
}

let pgPool = null;
if (hasDbConfig) {
  try {
    pgPool = process.env.DATABASE_URL
      ? new Pool({ connectionString: process.env.DATABASE_URL })
      : new Pool({
          host: process.env.DB_HOST,
          port: process.env.DB_PORT,
          database: process.env.DB_NAME,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
        });

    pgPool.on('error', (err) => {
      console.error('Ошибка базы данных:', err.message);
    });
  } catch (err) {
    console.warn('[AI Studio] PostgreSQL init failed — using in-memory mock DB:', err.message);
    useMock = true;
  }
} else {
  console.warn('[AI Studio] PostgreSQL not configured — using in-memory mock DB');
}

const pool = {
  query: (...args) => (useMock || !pgPool ? getMockPool().query(...args) : pgPool.query(...args)),
  connect: (...args) => (useMock || !pgPool ? getMockPool().connect(...args) : pgPool.connect(...args)),
  on: (...args) => (pgPool ? pgPool.on(...args) : undefined),
};

// Проверка подключения при запуске сервера
async function checkConnection() {
  if (useMock || !pgPool) {
    console.log('Работает встроенная память (PostgreSQL не настроен)');
    return;
  }
  try {
    const result = await pgPool.query('SELECT NOW() AS now');
    console.log('База данных подключена:', result.rows[0].now);
  } catch (err) {
    console.warn('[AI Studio] Не удалось подключиться к PostgreSQL — переключение на встроенную память:', err.message);
    useMock = true;
  }
}

module.exports = { pool, checkConnection };