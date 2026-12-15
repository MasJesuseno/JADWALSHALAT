/**
 * Skrip inisialisasi database MySQL otomatis dari file database/schema.sql & database/seed.sql
 * Menjalankan: node scripts/init-db.js
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function main() {
  const {
    DB_HOST = '127.0.0.1',
    DB_PORT = 3306,
    DB_USER = 'root',
    DB_PASSWORD = '',
    DB_NAME = 'jadwal_shalat_masjid'
  } = process.env;

  console.log(`Menghubungkan ke MySQL ${DB_HOST}:${DB_PORT} sebagai ${DB_USER}...`);

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true
  });

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await conn.query(`USE \`${DB_NAME}\`;`);
    console.log(`Database '${DB_NAME}' siap digunakan.`);

    const schemaSql = fs.readFileSync(
      path.join(__dirname, '..', 'database', 'schema.sql'),
      'utf8'
    );
    await conn.query(schemaSql);
    console.log('Skema tabel (database/schema.sql) berhasil di-import.');

    if (process.argv.includes('--with-seed')) {
      const seedSql = fs.readFileSync(
        path.join(__dirname, '..', 'database', 'seed.sql'),
        'utf8'
      );
      await conn.query(seedSql);
      console.log('Seed data awal (database/seed.sql) berhasil di-import.');
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Gagal inisialisasi database:', err.message);
  process.exit(1);
});
