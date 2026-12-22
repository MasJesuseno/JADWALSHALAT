/**
 * Migrasi aman: menambahkan kolom informasi rekening masjid pada tabel `mosques`
 * Jalankan: node scripts/migrate-rekening.js
 */
require('dotenv').config();
const { pool } = require('../src/config/db');

async function addColumnIfMissing(column, definition) {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mosques' AND COLUMN_NAME = ?`,
    [column]
  );
  if (rows.length) {
    console.log(`Kolom mosques.${column} sudah ada.`);
    return;
  }
  await pool.query(`ALTER TABLE mosques ADD COLUMN \`${column}\` ${definition}`);
  console.log(`Kolom mosques.${column} berhasil ditambahkan.`);
}

async function main() {
  await addColumnIfMissing('bank_name', "VARCHAR(100) NOT NULL DEFAULT '' COMMENT 'Nama bank untuk info rekening'");
  await addColumnIfMissing('bank_account_number', "VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'Nomor rekening masjid'");
  await addColumnIfMissing('bank_account_name', "VARCHAR(150) NOT NULL DEFAULT '' COMMENT 'Nama pemilik rekening'");
  await addColumnIfMissing('bank_qris_path', "VARCHAR(255) NULL DEFAULT NULL COMMENT 'URL path gambar QRIS masjid'");
  await pool.end();
}

main().catch((err) => {
  console.error('Gagal migrasi rekening:', err.message);
  process.exit(1);
});
