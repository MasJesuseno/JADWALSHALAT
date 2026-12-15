/**
 * Migrasi aman:
 * 1) Menambahkan tipe 'tarhim' pada ENUM `audio_files.type`
 * 2) Membuat tabel `pre_adzan_schedules` untuk jadwal Tarhim / audio sebelum adzan
 * Jalankan: node scripts/migrate-tarhim.js
 */
require('dotenv').config();
const { pool } = require('../src/config/db');

async function main() {
  // 1. Update ENUM audio_files.type agar mendukung 'tarhim'
  await pool.query(
    "ALTER TABLE `audio_files` MODIFY COLUMN `type` ENUM('adzan_subuh', 'adzan_regular', 'murotal', 'tarhim') NOT NULL"
  );
  console.log("ENUM audio_files.type berhasil diperbarui (mendukung 'tarhim').");

  // 2. Buat tabel pre_adzan_schedules jika belum ada
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`pre_adzan_schedules\` (
      \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
      \`mosque_id\` INT UNSIGNED NOT NULL,
      \`audio_file_id\` INT UNSIGNED NOT NULL,
      \`title\` VARCHAR(150) NOT NULL,
      \`prayer_key\` ENUM('subuh', 'dzuhur', 'ashar', 'maghrib', 'isya') NOT NULL COMMENT 'Waktu shalat tujuan',
      \`minutes_before\` SMALLINT UNSIGNED NOT NULL DEFAULT 5 COMMENT 'Mulai diputar N menit sebelum adzan',
      \`play_duration_seconds\` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Batas durasi pemutaran (detik); 0 = putar penuh s/d adzan',
      \`days_of_week\` VARCHAR(20) NOT NULL DEFAULT '0,1,2,3,4,5,6' COMMENT '0=Minggu,1=Senin,...,5=Jumat,6=Sabtu',
      \`is_enabled\` TINYINT(1) NOT NULL DEFAULT 1,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      KEY \`idx_preadzan_mosque_enabled\` (\`mosque_id\`, \`is_enabled\`, \`prayer_key\`),
      CONSTRAINT \`fk_preadzan_mosque\`
        FOREIGN KEY (\`mosque_id\`) REFERENCES \`mosques\` (\`id\`)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT \`fk_preadzan_audio\`
        FOREIGN KEY (\`audio_file_id\`) REFERENCES \`audio_files\` (\`id\`)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('Tabel pre_adzan_schedules siap digunakan.');

  await pool.end();
}

main().catch((err) => {
  console.error('Gagal migrasi Tarhim:', err.message);
  process.exit(1);
});
