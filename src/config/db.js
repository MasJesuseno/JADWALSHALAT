const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'jadwal_shalat_masjid',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  charset: 'utf8mb4',
  dateStrings: true,
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false'
});

/**
 * Helper aman untuk parse kolom JSON MySQL (bisa string atau sudah object tergantung driver/versi MySQL)
 */
function parseJsonField(val, fallback = {}) {
  if (val === null || val === undefined) return { ...fallback };
  if (typeof val === 'object') return { ...fallback, ...val };
  try {
    return { ...fallback, ...JSON.parse(val) };
  } catch {
    return { ...fallback };
  }
}

async function testConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    return true;
  } finally {
    conn.release();
  }
}

module.exports = {
  pool,
  parseJsonField,
  testConnection
};
