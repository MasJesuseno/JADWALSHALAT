const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'jadwal-shalat-masjid-dev-secret-change-in-staging';
}

function signToken(payload, expiresIn = process.env.JWT_EXPIRES_IN || '30d') {
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

/**
 * Verifikasi token JWT dan pastikan user & masjid masih aktif
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.query && req.query.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ message: 'Sesi tidak ditemukan. Silakan login kembali.' });
    }

    const decoded = jwt.verify(token, getJwtSecret());

    const [rows] = await pool.query(
      `SELECT u.id, u.mosque_id, u.username, u.full_name, u.role, u.is_active AS user_active,
              m.is_active AS mosque_active, m.name AS mosque_name, m.organization
       FROM users u
       INNER JOIN mosques m ON m.id = u.mosque_id
       WHERE u.id = ? AND u.mosque_id = ?
       LIMIT 1`,
      [decoded.userId, decoded.mosqueId]
    );

    if (rows.length === 0 || !rows[0].user_active || !rows[0].mosque_active) {
      return res.status(401).json({ message: 'Akun atau masjid tidak aktif. Hubungi admin.' });
    }

    const userRow = rows[0];
    req.user = {
      userId: userRow.id,
      mosqueId: userRow.mosque_id,
      username: userRow.username,
      fullName: userRow.full_name,
      role: userRow.role,
      mosqueName: userRow.mosque_name,
      organization: userRow.organization,
      pinVerified: Boolean(decoded.pinVerified)
    };

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Sesi login telah berakhir. Silakan login kembali.' });
    }
    return res.status(401).json({ message: 'Token autentikasi tidak valid.' });
  }
}

/**
 * Memerlukan role admin / super_admin ATAU sesi TV yang sudah verifikasi PIN Admin
 */
function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: 'Autentikasi diperlukan.' });
  }
  const isAdminRole = req.user.role === 'admin' || req.user.role === 'super_admin';
  if (isAdminRole || req.user.pinVerified) {
    return next();
  }
  return res.status(403).json({
    message: 'Akses ditolak. Diperlukan akun Admin atau verifikasi PIN Pengaturan Masjid.'
  });
}

module.exports = {
  signToken,
  authenticate,
  requireAdmin
};
