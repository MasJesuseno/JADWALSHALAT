require('dotenv').config();
const app = require('./app');
const { testConnection } = require('./config/db');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

async function startServer() {
  try {
    await testConnection();
    console.log('[DB] Koneksi MySQL berhasil.');
  } catch (err) {
    console.warn('[DB] Peringatan: Belum dapat terhubung ke MySQL saat startup:', err.message);
    console.warn('[DB] Pastikan layanan MySQL berjalan dan konfigurasi .env sudah benar.');
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`================================================================`);
    console.log(`  Jadwal Shalat Digital TV Masjid (Multi-Masjid)`);
    console.log(`  Server berjalan di : http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    console.log(`  Halaman Login      : http://localhost:${PORT}/login`);
    console.log(`  Layar TV Masjid    : http://localhost:${PORT}/tv`);
    console.log(`  Panel Pengaturan   : http://localhost:${PORT}/admin`);
    console.log(`  Environment        : ${process.env.NODE_ENV || 'development'}`);
    console.log(`================================================================`);
  });

  const shutdown = (signal) => {
    console.log(`\n[SERVER] Menerima sinyal ${signal}, menutup server dengan aman...`);
    server.close(() => {
      console.log('[SERVER] Server ditutup.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
