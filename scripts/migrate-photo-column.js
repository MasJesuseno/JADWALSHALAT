/**
 * Migrasi aman: menambahkan kolom `photo_path` ke tabel `mosques` jika belum ada.
 * Jalankan: node scripts/migrate-photo-column.js
 */
require('dotenv').config();
const { pool } = require('../src/config/db');

async function main() {
  const [cols] = await pool.query("SHOW COLUMNS FROM mosques LIKE 'photo_path'");
  if (!cols.length) {
    await pool.query(
      "ALTER TABLE mosques ADD COLUMN photo_path VARCHAR(255) NULL DEFAULT NULL COMMENT 'URL path foto/logo profil masjid' AFTER organization"
    );
    console.log('Kolom photo_path berhasil ditambahkan ke tabel mosques.');
  } else {
    console.log('Kolom photo_path sudah tersedia di tabel mosques.');
  }
  await pool.end();
}

main().catch((err) => {
  console.error('Gagal migrasi kolom photo_path:', err.message);
  process.exit(1);
});
