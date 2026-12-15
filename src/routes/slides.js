const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { uploadSlide, safeDeleteUploadedFile } = require('../middleware/upload');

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
 * GET /api/slides
 * Super admin dapat memfilter ?mosque_id=all (default) atau ?mosque_id=<id>.
 * Admin biasa selalu terisolasi ke req.user.mosqueId.
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const isSuper = req.user.role === 'super_admin';
    const filterParam = String(req.query.mosque_id || '').trim();

    let whereSql = 'WHERE sp.mosque_id = ?';
    let params = [req.user.mosqueId];

    if (isSuper) {
      if (!filterParam || filterParam === 'all') {
        whereSql = '';
        params = [];
      } else {
        whereSql = 'WHERE sp.mosque_id = ?';
        params = [Number(filterParam) || req.user.mosqueId];
      }
    }

    const [rows] = await pool.query(
      `SELECT sp.id, sp.mosque_id, m.name AS mosque_name, sp.title, sp.caption,
              sp.image_path, sp.sort_order, sp.is_active, sp.created_at
       FROM slide_photos sp
       INNER JOIN mosques m ON m.id = sp.mosque_id
       ${whereSql}
       ORDER BY sp.mosque_id ASC, sp.sort_order ASC, sp.id ASC`,
      params
    );

    const [mosques] = isSuper
      ? await pool.query('SELECT id, name FROM mosques WHERE is_active = 1 ORDER BY id ASC')
      : await pool.query('SELECT id, name FROM mosques WHERE id = ? LIMIT 1', [req.user.mosqueId]);

    res.json({ slides: rows, mosques });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/slides (multipart/form-data: image, mosque_id, title, caption, sort_order, is_active)
 */
router.post('/', authenticate, requireAdmin, uploadSlide.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'File foto slide wajib diunggah.' });
    }

    const targetMosqueId = await resolveTargetMosqueId(req.user, req.body.mosque_id);
    const title = String(req.body.title || '').trim();
    const caption = String(req.body.caption || '').trim();
    const isActive = req.body.is_active === '0' || req.body.is_active === false ? 0 : 1;

    let sortOrder = Number(req.body.sort_order);
    if (Number.isNaN(sortOrder)) {
      const [[maxRow]] = await pool.query(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM slide_photos WHERE mosque_id = ?',
        [targetMosqueId]
      );
      sortOrder = Number(maxRow.max_order) + 1;
    }

    const imagePath = `/uploads/slides/${req.file.filename}`;
    const [result] = await pool.query(
      `INSERT INTO slide_photos (mosque_id, title, caption, image_path, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [targetMosqueId, title, caption, imagePath, sortOrder, isActive]
    );

    res.status(201).json({
      message: 'Foto slide berhasil diunggah.',
      slide: {
        id: result.insertId,
        mosque_id: targetMosqueId,
        title,
        caption,
        image_path: imagePath,
        sort_order: sortOrder,
        is_active: isActive
      }
    });
  } catch (err) {
    if (req.file) safeDeleteUploadedFile(`/uploads/slides/${req.file.filename}`);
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

    const isSuper = req.user.role === 'super_admin';
    await conn.beginTransaction();
    for (const item of items) {
      if (isSuper) {
        await conn.query('UPDATE slide_photos SET sort_order = ? WHERE id = ?', [
          Number(item.sort_order) || 0,
          Number(item.id)
        ]);
      } else {
        await conn.query(
          'UPDATE slide_photos SET sort_order = ? WHERE id = ? AND mosque_id = ?',
          [Number(item.sort_order) || 0, Number(item.id), req.user.mosqueId]
        );
      }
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
 * Mendukung ubah mosque_id (super_admin), title, caption, sort_order, is_active, dan opsional ganti file foto
 */
router.put('/:id', authenticate, requireAdmin, uploadSlide.single('image'), async (req, res, next) => {
  try {
    const slideId = Number(req.params.id);
    const isSuper = req.user.role === 'super_admin';
    const [existing] = isSuper
      ? await pool.query('SELECT * FROM slide_photos WHERE id = ? LIMIT 1', [slideId])
      : await pool.query('SELECT * FROM slide_photos WHERE id = ? AND mosque_id = ? LIMIT 1', [
          slideId,
          req.user.mosqueId
        ]);

    if (!existing.length) {
      if (req.file) safeDeleteUploadedFile(`/uploads/slides/${req.file.filename}`);
      return res.status(404).json({ message: 'Foto slide tidak ditemukan.' });
    }

    const cur = existing[0];
    const targetMosqueId =
      req.body.mosque_id !== undefined
        ? await resolveTargetMosqueId(req.user, req.body.mosque_id)
        : cur.mosque_id;
    const title = req.body.title !== undefined ? String(req.body.title).trim() : cur.title;
    const caption = req.body.caption !== undefined ? String(req.body.caption).trim() : cur.caption;
    const sortOrder =
      req.body.sort_order !== undefined && req.body.sort_order !== ''
        ? Number(req.body.sort_order)
        : cur.sort_order;
    const isActive =
      req.body.is_active !== undefined
        ? req.body.is_active === '0' || req.body.is_active === 0 || req.body.is_active === false
          ? 0
          : 1
        : cur.is_active;

    let imagePath = cur.image_path;
    if (req.file) {
      imagePath = `/uploads/slides/${req.file.filename}`;
    }

    await pool.query(
      `UPDATE slide_photos
       SET mosque_id = ?, title = ?, caption = ?, image_path = ?, sort_order = ?, is_active = ?
       WHERE id = ?`,
      [targetMosqueId, title, caption, imagePath, sortOrder, isActive, slideId]
    );

    if (req.file && cur.image_path && cur.image_path !== imagePath) {
      safeDeleteUploadedFile(cur.image_path);
    }

    res.json({
      message: 'Foto slide berhasil diperbarui.',
      slide: {
        ...cur,
        mosque_id: targetMosqueId,
        title,
        caption,
        image_path: imagePath,
        sort_order: sortOrder,
        is_active: isActive
      }
    });
  } catch (err) {
    if (req.file) safeDeleteUploadedFile(`/uploads/slides/${req.file.filename}`);
    next(err);
  }
});

/**
 * DELETE /api/slides/:id
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const slideId = Number(req.params.id);
    const isSuper = req.user.role === 'super_admin';
    const [rows] = isSuper
      ? await pool.query('SELECT id, image_path FROM slide_photos WHERE id = ? LIMIT 1', [slideId])
      : await pool.query('SELECT id, image_path FROM slide_photos WHERE id = ? AND mosque_id = ? LIMIT 1', [
          slideId,
          req.user.mosqueId
        ]);

    if (!rows.length) {
      return res.status(404).json({ message: 'Foto slide tidak ditemukan.' });
    }

    await pool.query('DELETE FROM slide_photos WHERE id = ?', [slideId]);
    safeDeleteUploadedFile(rows[0].image_path);

    res.json({ message: 'Foto slide berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
