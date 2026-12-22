/**
 * Migrasi aman: menambahkan kolom `show_audio_panel` ke tabel `mosques` jika belum ada.
 * Default = 1 (tampilkan panel pemutaran audio di layar TV/publik).
 * Jalankan: node scripts/migrate-show-audio-panel.js
 */
require('dotenv').config();
const { pool } = require('../src/config/db');

async function main() {
  const [cols] = await pool.query("SHOW COLUMNS FROM mosques LIKE 'show_audio_panel'");
  if (!cols.length) {
    await pool.query(
      "ALTER TABLE mosques ADD COLUMN show_audio_panel TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = tampilkan kartu pemutaran audio di layar TV/publik, 0 = sembunyikan' AFTER slide_interval_seconds"
    );
    console.log('Kolom show_audio_panel berhasil ditambahkan ke tabel mosques.');
  } else {
    console.log('Kolom show_audio_panel sudah tersedia di tabel mosques.');
  }
  await pool.end();
}

main().catch((err) => {
  console.error('Gagal migrasi kolom show_audio_panel:', err.message);
  process.exit(1);
});
