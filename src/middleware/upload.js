const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const SLIDES_DIR = path.join(__dirname, '..', '..', 'public', 'uploads', 'slides');
const AUDIO_DIR = path.join(__dirname, '..', '..', 'public', 'uploads', 'audio');
const MOSQUES_DIR = path.join(__dirname, '..', '..', 'public', 'uploads', 'mosques');

fs.mkdirSync(SLIDES_DIR, { recursive: true });
fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(MOSQUES_DIR, { recursive: true });

function makeSafeFilename(mosqueId, originalName, fallbackExt) {
  const ext = (path.extname(originalName || '').toLowerCase() || fallbackExt).replace(/[^a-z0-9.]/g, '');
  const rand = crypto.randomBytes(6).toString('hex');
  return `m${mosqueId}-${Date.now()}-${rand}${ext}`;
}

const slideStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, SLIDES_DIR),
  filename: (req, file, cb) => {
    const mosqueId = req.user?.mosqueId || 0;
    cb(null, makeSafeFilename(mosqueId, file.originalname, '.jpg'));
  }
});

const audioStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, AUDIO_DIR),
  filename: (req, file, cb) => {
    const mosqueId = req.user?.mosqueId || 0;
    cb(null, makeSafeFilename(mosqueId, file.originalname, '.mp3'));
  }
});

const mosquePhotoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, MOSQUES_DIR),
  filename: (req, file, cb) => {
    const mosqueId = req.user?.mosqueId || 0;
    cb(null, makeSafeFilename(mosqueId, file.originalname, '.jpg'));
  }
});

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml'
]);

const ALLOWED_AUDIO_MIME = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm'
]);

const uploadSlide = multer({
  storage: slideStorage,
  limits: {
    fileSize: Number(process.env.MAX_IMAGE_UPLOAD_MB || 10) * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_IMAGE_MIME.has(file.mimetype) || ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].includes(ext)) {
      return cb(null, true);
    }
    cb(new Error('Format gambar tidak didukung. Gunakan JPG, PNG, WebP, atau SVG.'));
  }
});

const uploadMosquePhoto = multer({
  storage: mosquePhotoStorage,
  limits: {
    fileSize: Number(process.env.MAX_IMAGE_UPLOAD_MB || 10) * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_IMAGE_MIME.has(file.mimetype) || ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].includes(ext)) {
      return cb(null, true);
    }
    cb(new Error('Format gambar tidak didukung. Gunakan JPG, PNG, WebP, atau SVG.'));
  }
});

const uploadAudio = multer({
  storage: audioStorage,
  limits: {
    fileSize: Number(process.env.MAX_AUDIO_UPLOAD_MB || 50) * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_AUDIO_MIME.has(file.mimetype) || ['.mp3', '.wav', '.ogg', '.m4a', '.aac'].includes(ext)) {
      return cb(null, true);
    }
    cb(new Error('Format audio tidak didukung. Gunakan MP3, WAV, OGG, atau M4A.'));
  }
});

/**
 * Hapus file upload fisik dengan aman (tidak menghapus file sampel bawaan `sample-*`)
 */
function safeDeleteUploadedFile(relativeUrlPath) {
  if (!relativeUrlPath || typeof relativeUrlPath !== 'string') return;
  const filename = path.basename(relativeUrlPath);
  if (!filename || filename.startsWith('sample-')) return;

  const fullPath = path.join(__dirname, '..', '..', 'public', relativeUrlPath.replace(/^\/+/, ''));
  const uploadsRoot = path.join(__dirname, '..', '..', 'public', 'uploads');

  if (fullPath.startsWith(uploadsRoot) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Abaikan jika gagal hapus file
    }
  }
}

module.exports = {
  uploadSlide,
  uploadAudio,
  uploadMosquePhoto,
  safeDeleteUploadedFile
};
