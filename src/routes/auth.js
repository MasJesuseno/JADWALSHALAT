const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { pool, parseJsonField } = require('../config/db');
const { signToken, authenticate } = require('../middleware/auth');
const { DEFAULT_IHTIYATH, DEFAULT_IQOMAH } = require('../services/prayerCalculator');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak percobaan login. Silakan coba lagi beberapa menit lagi.' }
});

/**
 * GET /api/auth/mosques
 * Daftar masjid aktif untuk dropdown pilihan masjid di halaman Login
 */
router.get('/mosques', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, code, name, organization, photo_path, city, timezone
       FROM mosques
       WHERE is_active = 1
       ORDER BY id ASC`
    );
    res.json({ mosques: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/login
 * Body: { mosque_id, username, password }
 */
router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const mosqueId = Number(req.body.mosque_id);
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (!mosqueId || !username || !password) {
      return res.status(400).json({
        message: 'Masjid, username, dan password wajib diisi.'
      });
    }

    const [rows] = await pool.query(
      `SELECT u.id, u.mosque_id, u.username, u.full_name, u.password_hash, u.role, u.is_active AS user_active,
              m.code AS mosque_code, m.name AS mosque_name, m.organization, m.city, m.timezone, m.is_active AS mosque_active
       FROM users u
       INNER JOIN mosques m ON m.id = u.mosque_id
       WHERE u.mosque_id = ? AND u.username = ?
       LIMIT 1`,
      [mosqueId, username]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Username atau password salah untuk masjid yang dipilih.' });
    }

    const user = rows[0];
    if (!user.user_active || !user.mosque_active) {
      return res.status(403).json({ message: 'Akun atau masjid ini sedang dinonaktifkan.' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ message: 'Username atau password salah untuk masjid yang dipilih.' });
    }

    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    const token = signToken({
      userId: user.id,
      mosqueId: user.mosque_id,
      username: user.username,
      role: user.role,
      pinVerified: user.role === 'admin' || user.role === 'super_admin'
    });

    res.json({
      token,
      user: {
        id: user.id,
        mosque_id: user.mosque_id,
        username: user.username,
        full_name: user.full_name,
        role: user.role
      },
      mosque: {
        id: user.mosque_id,
        code: user.mosque_code,
        name: user.mosque_name,
        organization: user.organization,
        city: user.city,
        timezone: user.timezone
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Ambil profil user & masjid aktif dari JWT
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, code, name, organization, photo_path, address, city, latitude, longitude, timezone,
              calculation_method, madhab, hijri_offset, ihtiyath_json, iqomah_durations_json,
              adzan_duration_seconds, slide_interval_seconds, show_audio_panel,
              active_adzan_audio_id, active_adzan_subuh_audio_id
       FROM mosques
       WHERE id = ?
       LIMIT 1`,
      [req.user.mosqueId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Data masjid tidak ditemukan.' });
    }

    const mosque = rows[0];
    mosque.ihtiyath_json = parseJsonField(mosque.ihtiyath_json, DEFAULT_IHTIYATH);
    mosque.iqomah_durations_json = parseJsonField(mosque.iqomah_durations_json, DEFAULT_IQOMAH);

    res.json({
      user: req.user,
      mosque
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/verify-pin
 * Verifikasi PIN Pengaturan (atau password admin masjid) dari layar TV untuk membuka Panel Pengaturan
 */
router.post('/verify-pin', authenticate, async (req, res, next) => {
  try {
    const pin = String(req.body.pin || '').trim();
    if (!pin) {
      return res.status(400).json({ message: 'PIN pengaturan wajib diisi.' });
    }

    const [mosques] = await pool.query(
      'SELECT id, admin_pin_hash FROM mosques WHERE id = ? LIMIT 1',
      [req.user.mosqueId]
    );

    if (mosques.length === 0) {
      return res.status(404).json({ message: 'Masjid tidak ditemukan.' });
    }

    let verified = false;
    if (mosques[0].admin_pin_hash) {
      verified = await bcrypt.compare(pin, mosques[0].admin_pin_hash);
    }

    // Fallback: izinkan juga jika user mengetikkan password salah satu akun admin masjid tersebut
    if (!verified) {
      const [admins] = await pool.query(
        `SELECT password_hash FROM users
         WHERE mosque_id = ? AND role IN ('admin', 'super_admin') AND is_active = 1`,
        [req.user.mosqueId]
      );
      for (const a of admins) {
        if (await bcrypt.compare(pin, a.password_hash)) {
          verified = true;
          break;
        }
      }
    }

    if (!verified) {
      return res.status(401).json({ message: 'PIN pengaturan salah.' });
    }

    // Beri token akses panel pengaturan selama 4 jam untuk masjid ini
    const settingsToken = signToken(
      {
        userId: req.user.userId,
        mosqueId: req.user.mosqueId,
        username: req.user.username,
        role: req.user.role,
        pinVerified: true
      },
      '4h'
    );

    res.json({
      verified: true,
      token: settingsToken
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
