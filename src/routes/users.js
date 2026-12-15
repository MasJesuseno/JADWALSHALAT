const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const VALID_ROLES = new Set(['tv_display', 'admin', 'super_admin']);

/**
 * GET /api/users
 * Daftar akun login milik masjid aktif (atau masjid tertentu jika super_admin)
 */
router.get('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const targetMosqueId =
      req.user.role === 'super_admin' && req.query.mosque_id
        ? Number(req.query.mosque_id)
        : req.user.mosqueId;

    const [rows] = await pool.query(
      `SELECT u.id, u.mosque_id, u.username, u.full_name, u.role, u.is_active, u.last_login_at, u.created_at,
              m.name AS mosque_name
       FROM users u
       INNER JOIN mosques m ON m.id = u.mosque_id
       WHERE u.mosque_id = ?
       ORDER BY u.id ASC`,
      [targetMosqueId]
    );
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users
 * Tambah akun login (tv_display / admin) untuk masjid aktif atau masjid lain (khusus super_admin)
 */
router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const targetMosqueId =
      req.user.role === 'super_admin' && req.body.mosque_id
        ? Number(req.body.mosque_id)
        : req.user.mosqueId;

    const username = String(req.body.username || '').trim();
    const fullName = String(req.body.full_name || '').trim();
    const password = String(req.body.password || '');
    let role = String(req.body.role || 'tv_display').trim();

    if (!VALID_ROLES.has(role)) {
      role = 'tv_display';
    }
    if (role === 'super_admin' && req.user.role !== 'super_admin') {
      role = 'admin';
    }

    if (!username || username.length < 3 || password.length < 6) {
      return res.status(400).json({
        message: 'Username minimal 3 karakter dan password minimal 6 karakter.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (mosque_id, username, full_name, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [targetMosqueId, username, fullName, passwordHash, role]
    );

    res.status(201).json({
      message: `Akun "${username}" berhasil ditambahkan.`,
      user: {
        id: result.insertId,
        mosque_id: targetMosqueId,
        username,
        full_name: fullName,
        role,
        is_active: 1
      }
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Username sudah terdaftar di masjid tersebut.' });
    }
    next(err);
  }
});

/**
 * PUT /api/users/:id
 */
router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const whereClause =
      req.user.role === 'super_admin' ? 'WHERE id = ?' : 'WHERE id = ? AND mosque_id = ?';
    const whereParams = req.user.role === 'super_admin' ? [id] : [id, req.user.mosqueId];

    const [existing] = await pool.query(`SELECT * FROM users ${whereClause} LIMIT 1`, whereParams);
    if (!existing.length) {
      return res.status(404).json({ message: 'Akun pengguna tidak ditemukan.' });
    }

    const cur = existing[0];
    const fullName = req.body.full_name !== undefined ? String(req.body.full_name).trim() : cur.full_name;
    let role = req.body.role !== undefined ? String(req.body.role).trim() : cur.role;
    if (!VALID_ROLES.has(role) || (role === 'super_admin' && req.user.role !== 'super_admin')) {
      role = cur.role;
    }
    const isActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : cur.is_active;

    let passwordSql = '';
    const params = [fullName, role, isActive];

    if (req.body.password && String(req.body.password).length >= 6) {
      passwordSql = ', password_hash = ?';
      params.push(await bcrypt.hash(String(req.body.password), 10));
    }

    params.push(id);
    await pool.query(
      `UPDATE users SET full_name = ?, role = ?, is_active = ? ${passwordSql} WHERE id = ?`,
      params
    );

    res.json({ message: 'Data akun pengguna berhasil diperbarui.' });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/users/:id
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (id === req.user.userId) {
      return res.status(400).json({ message: 'Tidak dapat menghapus akun yang sedang login.' });
    }

    const sql =
      req.user.role === 'super_admin'
        ? 'DELETE FROM users WHERE id = ?'
        : 'DELETE FROM users WHERE id = ? AND mosque_id = ?';
    const params = req.user.role === 'super_admin' ? [id] : [id, req.user.mosqueId];

    const [result] = await pool.query(sql, params);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Akun pengguna tidak ditemukan.' });
    }
    res.json({ message: 'Akun pengguna berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
