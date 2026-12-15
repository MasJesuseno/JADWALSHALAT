const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { uploadSlide, safeDeleteUploadedFile } = require('../middleware/upload');

const router = express.Router();

/**
 * GET /api/slides
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, mosque_id, title, caption, image_path, sort_order, is_active, created_at
       FROM slide_photos
       WHERE mosque_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [req.user.mosqueId]
    );
    res.json({ slides: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/slides (multipart/form-data: image, title, caption, sort_order, is_active)
 */
router.post('/', authenticate, requireAdmin, uploadSlide.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'File foto slide wajib diunggah.' });
    }

    const title = String(req.body.title || '').trim();
    const caption = String(req.body.caption || '').trim();
    const isActive = req.body.is_active === '0' || req.body.is_active === false ? 0 : 1;

    let sortOrder = Number(req.body.sort_order);
    if (Number.isNaN(sortOrder)) {
      const [[maxRow]] = await pool.query(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM slide_photos WHERE mosque_id = ?',
        [req.user.mosqueId]
      );
      sortOrder = Number(maxRow.max_order) + 1;
    }

    const imagePath = `/uploads/slides/${req.file.filename}`;
    const [result] = await pool.query(
      `INSERT INTO slide_photos (mosque_id, title, caption, image_path, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.mosqueId, title, caption, imagePath, sortOrder, isActive]
    );

    res.status(201).json({
      message: 'Foto slide berhasil diunggah.',
      slide: {
        id: result.insertId,
        mosque_id: req.user.mosqueId,
        title,
        caption,
        image_path: imagePath,
        sort_order: sortOrder,
        is_active: isActive
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/slides/reorder/batch
 * Body: { order: [{ id, sort_order }, ...] }
 */
router.put('/reorder/batch', authenticate, requireAdmin, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const items = Array.isArray(req.body.order) ? req.body.order : [];
    if (!items.length) {
      return res.status(400).json({ message: 'Data urutan slide kosong.' });
    }

    await conn.beginTransaction();
    for (const item of items) {
      await conn.query(
        'UPDATE slide_photos SET sort_order = ? WHERE id = ? AND mosque_id = ?',
        [Number(item.sort_order) || 0, Number(item.id), req.user.mosqueId]
      );
    }
    await conn.commit();

    res.json({ message: 'Urutan foto slide berhasil diperbarui.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/**
 * PUT /api/slides/:id
 */
router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const slideId = Number(req.params.id);
    const [existing] = await pool.query(
      'SELECT * FROM slide_photos WHERE id = ? AND mosque_id = ? LIMIT 1',
      [slideId, req.user.mosqueId]
    );
    if (!existing.length) {
      return res.status(404).json({ message: 'Foto slide tidak ditemukan.' });
    }

    const cur = existing[0];
    const title = req.body.title !== undefined ? String(req.body.title).trim() : cur.title;
    const caption = req.body.caption !== undefined ? String(req.body.caption).trim() : cur.caption;
    const sortOrder = req.body.sort_order !== undefined ? Number(req.body.sort_order) : cur.sort_order;
    const isActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : cur.is_active;

    await pool.query(
      `UPDATE slide_photos SET title = ?, caption = ?, sort_order = ?, is_active = ?
       WHERE id = ? AND mosque_id = ?`,
      [title, caption, sortOrder, isActive, slideId, req.user.mosqueId]
    );

    res.json({
      message: 'Foto slide berhasil diperbarui.',
      slide: { ...cur, title, caption, sort_order: sortOrder, is_active: isActive }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/slides/:id
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const slideId = Number(req.params.id);
    const [rows] = await pool.query(
      'SELECT id, image_path FROM slide_photos WHERE id = ? AND mosque_id = ? LIMIT 1',
      [slideId, req.user.mosqueId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: 'Foto slide tidak ditemukan.' });
    }

    await pool.query('DELETE FROM slide_photos WHERE id = ? AND mosque_id = ?', [
      slideId,
      req.user.mosqueId
    ]);
    safeDeleteUploadedFile(rows[0].image_path);

    res.json({ message: 'Foto slide berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
