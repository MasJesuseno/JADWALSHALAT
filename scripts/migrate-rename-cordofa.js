/**
 * Migrasi aman: mengganti seluruh ejaan 'Kordofa' -> 'Cordofa' (termasuk KORDOFA / kordofa)
 * pada data di seluruh tabel database tanpa mengubah password_hash.
 * Jalankan: node scripts/migrate-rename-cordofa.js
 */
require('dotenv').config();
const { pool } = require('../src/config/db');

function replaceExpr(col) {
  return `REPLACE(REPLACE(REPLACE(${col}, 'Kordofa', 'Cordofa'), 'KORDOFA', 'CORDOFA'), 'kordofa', 'cordofa')`;
}

async function main() {
  const updates = [
    { table: 'mosques', cols: ['code', 'name', 'organization', 'address'] },
    { table: 'users', cols: ['username', 'full_name'] },
    { table: 'slide_photos', cols: ['title', 'caption'] },
    { table: 'running_texts', cols: ['content'] },
    { table: 'audio_files', cols: ['title'] },
    { table: 'murotal_schedules', cols: ['title'] },
    { table: 'pre_adzan_schedules', cols: ['title'] }
  ];

  for (const { table, cols } of updates) {
    const setSql = cols.map((c) => `\`${c}\` = ${replaceExpr(`\`${c}\``)}`).join(', ');
    const whereSql = cols.map((c) => `LOWER(\`${c}\`) LIKE '%kordofa%'`).join(' OR ');
    const [result] = await pool.query(`UPDATE \`${table}\` SET ${setSql} WHERE ${whereSql}`);
    console.log(`${table}: ${result.affectedRows} baris diperbarui`);
  }

  await pool.end();
  console.log('Migrasi Kordofa -> Cordofa selesai.');
}

main().catch((err) => {
  console.error('Gagal migrasi rename Cordofa:', err.message);
  process.exit(1);
});
