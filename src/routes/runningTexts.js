const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

async function resolveTargetMosqueId(reqUser, requestedMosqueId) {
  if (reqUser.role !== 'super_admin' || !requestedMosqueId) {
    return reqUser.mosqueId;
  }
  const targetId = Number(requestedMosqueId);
  if (!targetId) return reqUser.mosqueId;
  const [rows] = await pool.query('SELECT id FROM mosques WHERE id = ? LIMIT 1', [targetId]);
  if (!rows.length) {
    const err = new Error('Masjid tujuan tidak ditemukan.');
    err.status = 400;
    throw err;
  }
  return targetId;
}

/**
 * GET /api/running-texts
 * Super admin dapat memfilter ?mosque_id=all (default) atau ?mosque_id=<id>.
 * Admin biasa selalu terisolasi ke req.user.mosqueId.
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const isSuper = req.user.role === 'super_admin';
    const filterParam = String(req.query.mosque_id || '').trim();

    let whereSql = 'WHERE rt.mosque_id = ?';
    let params = [req.user.mosqueId];

    if (isSuper) {
      if (!filterParam || filterParam === 'all') {
        whereSql = '';
        params = [];
      } else {
        whereSql = 'WHERE rt.mosque_id = ?';
        params = [Number(filterParam) || req.user.mosqueId];
      }
    }

    const [rows] = await pool.query(
      `SELECT rt.id, rt.mosque_id, m.name AS mosque_name, rt.content,
              rt.sort_order, rt.is_active, rt.created_at, rt.updated_at
       FROM running_texts rt
       INNER JOIN mosques m ON m.id = rt.mosque_id
       ${whereSql}
       ORDER BY rt.mosque_id ASC, rt.sort_order ASC, rt.id ASC`,
      params
    );

    const [mosques] = isSuper
      ? await pool.query('SELECT id, name FROM mosques WHERE is_active = 1 ORDER BY id ASC')
      : await pool.query('SELECT id, name FROM mosques WHERE id = ? LIMIT 1', [req.user.mosqueId]);

    res.json({ runningTexts: rows, mosques });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/running-texts
 */
router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const content = String(req.body.content || '').trim();
    if (!content) {
      return res.status(400).json({ message: 'Isi running text tidak boleh kosong.' });
    }

    const targetMosqueId = await resolveTargetMosqueId(req.user, req.body.mosque_id);
    const isActive = req.body.is_active === false || req.body.is_active === 0 ? 0 : 1;
    let sortOrder = Number(req.body.sort_order);
    if (Number.isNaN(sortOrder)) {
      const [[maxRow]] = await pool.query(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM running_texts WHERE mosque_id = ?',
        [targetMosqueId]
      );
      sortOrder = Number(maxRow.max_order) + 1;
    }

    const [result] = await pool.query(
      `INSERT INTO running_texts (mosque_id, content, sort_order, is_active)
       VALUES (?, ?, ?, ?)`,
      [targetMosqueId, content, sortOrder, isActive]
    );

    res.status(201).json({
      message: 'Running text berhasil ditambahkan.',
      runningText: {
        id: result.insertId,
        mosque_id: targetMosqueId,
        content,
        sort_order: sortOrder,
        is_active: isActive
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/running-texts/:id
 */
router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const isSuper = req.user.role === 'super_admin';
    const [existing] = isSuper
      ? await pool.query('SELECT * FROM running_texts WHERE id = ? LIMIT 1', [id])
      : await pool.query('SELECT * FROM running_texts WHERE id = ? AND mosque_id = ? LIMIT 1', [
          id,
          req.user.mosqueId
        ]);

    if (!existing.length) {
      return res.status(404).json({ message: 'Running text tidak ditemukan.' });
    }

    const cur = existing[0];
    const targetMosqueId =
      req.body.mosque_id !== undefined
        ? await resolveTargetMosqueId(req.user, req.body.mosque_id)
        : cur.mosque_id;
    const content = req.body.content !== undefined ? String(req.body.content).trim() : cur.content;
    if (!content) {
      return res.status(400).json({ message: 'Isi running text tidak boleh kosong.' });
    }
    const sortOrder = req.body.sort_order !== undefined ? Number(req.body.sort_order) : cur.sort_order;
    const isActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : cur.is_active;

    await pool.query(
      `UPDATE running_texts SET mosque_id = ?, content = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [targetMosqueId, content, sortOrder, isActive, id]
    );

    res.json({
      message: 'Running text berhasil diperbarui.',
      runningText: { ...cur, mosque_id: targetMosqueId, content, sort_order: sortOrder, is_active: isActive }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/running-texts/:id
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const isSuper = req.user.role === 'super_admin';
    const [result] = isSuper
      ? await pool.query('DELETE FROM running_texts WHERE id = ?', [id])
      : await pool.query('DELETE FROM running_texts WHERE id = ? AND mosque_id = ?', [
          id,
          req.user.mosqueId
        ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Running text tidak ditemukan.' });
    }
    res.json({ message: 'Running text berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
