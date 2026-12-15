const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/running-texts
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, mosque_id, content, sort_order, is_active, created_at, updated_at
       FROM running_texts
       WHERE mosque_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [req.user.mosqueId]
    );
    res.json({ runningTexts: rows });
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

    const isActive = req.body.is_active === false || req.body.is_active === 0 ? 0 : 1;
    let sortOrder = Number(req.body.sort_order);
    if (Number.isNaN(sortOrder)) {
      const [[maxRow]] = await pool.query(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM running_texts WHERE mosque_id = ?',
        [req.user.mosqueId]
      );
      sortOrder = Number(maxRow.max_order) + 1;
    }

    const [result] = await pool.query(
      `INSERT INTO running_texts (mosque_id, content, sort_order, is_active)
       VALUES (?, ?, ?, ?)`,
      [req.user.mosqueId, content, sortOrder, isActive]
    );

    res.status(201).json({
      message: 'Running text berhasil ditambahkan.',
      runningText: {
        id: result.insertId,
        mosque_id: req.user.mosqueId,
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
    const [existing] = await pool.query(
      'SELECT * FROM running_texts WHERE id = ? AND mosque_id = ? LIMIT 1',
      [id, req.user.mosqueId]
    );
    if (!existing.length) {
      return res.status(404).json({ message: 'Running text tidak ditemukan.' });
    }

    const cur = existing[0];
    const content = req.body.content !== undefined ? String(req.body.content).trim() : cur.content;
    if (!content) {
      return res.status(400).json({ message: 'Isi running text tidak boleh kosong.' });
    }
    const sortOrder = req.body.sort_order !== undefined ? Number(req.body.sort_order) : cur.sort_order;
    const isActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : cur.is_active;

    await pool.query(
      `UPDATE running_texts SET content = ?, sort_order = ?, is_active = ?
       WHERE id = ? AND mosque_id = ?`,
      [content, sortOrder, isActive, id, req.user.mosqueId]
    );

    res.json({
      message: 'Running text berhasil diperbarui.',
      runningText: { ...cur, content, sort_order: sortOrder, is_active: isActive }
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
    const [result] = await pool.query(
      'DELETE FROM running_texts WHERE id = ? AND mosque_id = ?',
      [id, req.user.mosqueId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Running text tidak ditemukan.' });
    }
    res.json({ message: 'Running text berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
