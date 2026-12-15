const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const multer = require('multer');
const { testConnection } = require('./config/db');

const authRoutes = require('./routes/auth');
const tvRoutes = require('./routes/tv');
const mosqueRoutes = require('./routes/mosque');
const schedulesRoutes = require('./routes/schedules');
const slidesRoutes = require('./routes/slides');
const runningTextsRoutes = require('./routes/runningTexts');
const audioRoutes = require('./routes/audio');
const murotalRoutes = require('./routes/murotal');
const preAdzanRoutes = require('./routes/preAdzan');
const usersRoutes = require('./routes/users');

const app = express();

// Trust proxy (penting jika di belakang Nginx / reverse proxy pada server staging)
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false, // Memastikan kompatibilitas Smart TV browser & media lokal
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

const corsOrigins = process.env.CORS_ORIGINS || '*';
app.use(
  cors({
    origin: corsOrigins === '*' ? '*' : corsOrigins.split(',').map((s) => s.trim()),
    credentials: true
  })
);

app.use(compression());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

// Health check untuk monitoring staging / PM2 / Nginx / Docker
app.get('/api/health', async (_req, res) => {
  try {
    await testConnection();
    res.json({
      status: 'ok',
      app: process.env.APP_NAME || 'Jadwal Shalat Digital - TV Masjid',
      env: process.env.NODE_ENV || 'development',
      db: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      db: 'disconnected',
      error: err.message,
      timestamp: new Date().toISOString()
    });
  }
});

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/tv', tvRoutes);
app.use('/api/mosque', mosqueRoutes);
app.use('/api/schedules', schedulesRoutes);
app.use('/api/slides', slidesRoutes);
app.use('/api/running-texts', runningTextsRoutes);
app.use('/api/audio', audioRoutes);
app.use('/api/murotal', murotalRoutes);
app.use('/api/pre-adzan', preAdzanRoutes);
app.use('/api/users', usersRoutes);

// Static Frontend & Uploaded Assets
const publicDir = path.join(__dirname, '..', 'public');
app.use(
  '/uploads',
  express.static(path.join(publicDir, 'uploads'), {
    maxAge: '7d',
    etag: true
  })
);
app.use(express.static(publicDir, { etag: true }));

// Route halaman utama
app.get('/', (_req, res) => {
  res.sendFile(path.join(publicDir, 'tv.html'));
});
app.get('/login', (_req, res) => {
  res.sendFile(path.join(publicDir, 'login.html'));
});
app.get('/tv', (_req, res) => {
  res.sendFile(path.join(publicDir, 'tv.html'));
});
app.get('/public', (_req, res) => {
  res.sendFile(path.join(publicDir, 'public.html'));
});
app.get('/jadwal', (_req, res) => {
  res.sendFile(path.join(publicDir, 'public.html'));
});
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(publicDir, 'admin.html'));
});

// 404 untuk API yang tidak ditemukan
app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'Endpoint API tidak ditemukan.' });
});

// Global Error Handler
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        message: 'Ukuran file melebihi batas maksimal yang diizinkan server.'
      });
    }
    return res.status(400).json({ message: `Gagal mengunggah file: ${err.message}` });
  }

  if (err.message && err.message.startsWith('Format ')) {
    return res.status(400).json({ message: err.message });
  }

  console.error('[ERROR]', err);
  res.status(err.status || 500).json({
    message: err.message || 'Terjadi kesalahan internal pada server.'
  });
});

module.exports = app;
