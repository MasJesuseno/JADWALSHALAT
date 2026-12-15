/**
 * Migrasi aman: menambahkan kolom `play_duration_seconds` ke tabel `murotal_schedules` jika belum ada.
 * Jalankan: node scripts/migrate-audio-duration.js
 */
require('dotenv').config();
const { pool } = require('../src/config/db');

async function main() {
  const [cols] = await pool.query("SHOW COLUMNS FROM murotal_schedules LIKE 'play_duration_seconds'");
  if (!cols.length) {
    await pool.query(
      "ALTER TABLE murotal_schedules ADD COLUMN play_duration_seconds INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Batas durasi pemutaran (detik); 0 = putar penuh sesuai file audio' AFTER play_time"
    );
    console.log('Kolom play_duration_seconds berhasil ditambahkan ke tabel murotal_schedules.');
  } else {
    console.log('Kolom play_duration_seconds sudah tersedia di tabel murotal_schedules.');
  }
  await pool.end();
}

main().catch((err) => {
  console.error('Gagal migrasi kolom play_duration_seconds:', err.message);
  process.exit(1);
});
