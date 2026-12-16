/**
 * Skrip import seed data awal (database/seed.sql) + generate aset sampel
 * Menjalankan: node scripts/seed.js
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function main() {
  // Pastikan aset sampel tersedia
  require('./generate-sample-assets');

  const {
    DB_HOST = '127.0.0.1',
    DB_PORT = 3306,
    DB_USER = 'root',
    DB_PASSWORD = '',
    DB_NAME = 'jadwal_shalat_masjid'
  } = process.env;

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    multipleStatements: true
  });

  try {
    const seedSql = fs.readFileSync(
      path.join(__dirname, '..', 'database', 'seed.sql'),
      'utf8'
    );
    await conn.query(seedSql);
    console.log('Seed data Masjid Cordofa - Dompet Dhuafa & contoh multi-masjid berhasil di-import.');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Gagal menjalankan seed:', err.message);
  process.exit(1);
});
