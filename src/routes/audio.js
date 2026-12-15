const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { uploadAudio, safeDeleteUploadedFile } = require('../middleware/upload');

const router = express.Router();

const VALID_TYPES = new Set(['adzan_subuh', 'adzan_regular', 'murotal', 'tarhim']);

/**
 * GET /api/audio
 * Daftar file audio milik masjid aktif + ID adzan yang sedang digunakan
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const [files] = await pool.query(
      `SELECT id, mosque_id, title, type, file_path, original_name, mime_type, file_size, duration_seconds, is_active, created_at
       FROM audio_files
       WHERE mosque_id = ?
       ORDER BY type ASC, id DESC`,
      [req.user.mosqueId]
    );

    const [[mosque]] = await pool.query(
      'SELECT active_adzan_audio_id, active_adzan_subuh_audio_id FROM mosques WHERE id = ? LIMIT 1',
      [req.user.mosqueId]
    );

    res.json({
      audioFiles: files,
      active_adzan_audio_id: mosque?.active_adzan_audio_id || null,
      active_adzan_subuh_audio_id: mosque?.active_adzan_subuh_audio_id || null
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/audio (multipart/form-data: audio, title, type, duration_seconds, set_as_active)
 */
router.post('/', authenticate, requireAdmin, uploadAudio.single('audio'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'File audio (MP3/WAV/OGG/M4A) wajib diunggah.' });
    }

    const type = String(req.body.type || '').trim();
    if (!VALID_TYPES.has(type)) {
      safeDeleteUploadedFile(`/uploads/audio/${req.file.filename}`);
      return res.status(400).json({
        message: 'Tipe audio tidak valid. Pilih: adzan_regular, adzan_subuh, tarhim, atau murotal.'
      });
    }

    const title = String(req.body.title || req.file.originalname || 'Audio Baru').trim();
    const durationSeconds = Math.max(0, Number(req.body.duration_seconds) || 0);
    const filePath = `/uploads/audio/${req.file.filename}`;

    const [result] = await pool.query(
      `INSERT INTO audio_files
        (mosque_id, title, type, file_path, original_name, mime_type, file_size, duration_seconds, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        req.user.mosqueId,
        title,
        type,
        filePath,
        req.file.originalname || req.file.filename,
        req.file.mimetype || 'audio/mpeg',
        req.file.size || 0,
        durationSeconds
      ]
    );

    const newAudioId = result.insertId;
    const setAsActive = req.body.set_as_active === '1' || req.body.set_as_active === 'true' || req.body.set_as_active === true;

    if (setAsActive && type === 'adzan_regular') {
      await pool.query('UPDATE mosques SET active_adzan_audio_id = ? WHERE id = ?', [
        newAudioId,
        req.user.mosqueId
      ]);
    } else if (setAsActive && type === 'adzan_subuh') {
      await pool.query('UPDATE mosques SET active_adzan_subuh_audio_id = ? WHERE id = ?', [
        newAudioId,
        req.user.mosqueId
      ]);
    }

    res.status(201).json({
      message: 'File audio berhasil diunggah.',
      audio: {
        id: newAudioId,
        mosque_id: req.user.mosqueId,
        title,
        type,
        file_path: filePath,
        original_name: req.file.originalname,
        mime_type: req.file.mimetype,
        file_size: req.file.size,
        duration_seconds: durationSeconds,
        is_active: 1
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/audio/active-adzan
 * Body: { active_adzan_audio_id?, active_adzan_subuh_audio_id? }
 */
router.put('/active-adzan', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const mosqueId = req.user.mosqueId;
    const regId = req.body.active_adzan_audio_id !== undefined ? Number(req.body.active_adzan_audio_id) || null : undefined;
    const subuhId = req.body.active_adzan_subuh_audio_id !== undefined ? Number(req.body.active_adzan_subuh_audio_id) || null : undefined;

    if (regId) {
      const [check] = await pool.query(
        'SELECT id FROM audio_files WHERE id = ? AND mosque_id = ? LIMIT 1',
        [regId, mosqueId]
      );
      if (!check.length) {
        return res.status(400).json({ message: 'File audio adzan reguler tidak ditemukan untuk masjid ini.' });
      }
    }

    if (subuhId) {
      const [check] = await pool.query(
        'SELECT id FROM audio_files WHERE id = ? AND mosque_id = ? LIMIT 1',
        [subuhId, mosqueId]
      );
      if (!check.length) {
        return res.status(400).json({ message: 'File audio adzan Subuh tidak ditemukan untuk masjid ini.' });
      }
    }

    const updates = [];
    const params = [];
    if (regId !== undefined) {
      updates.push('active_adzan_audio_id = ?');
      params.push(regId);
    }
    if (subuhId !== undefined) {
      updates.push('active_adzan_subuh_audio_id = ?');
      params.push(subuhId);
    }

    if (!updates.length) {
      return res.status(400).json({ message: 'Tidak ada pilihan suara adzan yang dikirim.' });
    }

    params.push(mosqueId);
    await pool.query(`UPDATE mosques SET ${updates.join(', ')} WHERE id = ?`, params);

    res.json({
      message: 'Suara adzan aktif berhasil diperbarui.',
      active_adzan_audio_id: regId,
      active_adzan_subuh_audio_id: subuhId
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/audio/:id
 * Edit judul, kategori, durasi (detik), dan opsional ganti file audio (multipart/form-data atau JSON)
 */
router.put('/:id', authenticate, requireAdmin, uploadAudio.single('audio'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query(
      'SELECT * FROM audio_files WHERE id = ? AND mosque_id = ? LIMIT 1',
      [id, req.user.mosqueId]
    );
    if (!existing.length) {
      if (req.file) safeDeleteUploadedFile(`/uploads/audio/${req.file.filename}`);
      return res.status(404).json({ message: 'File audio tidak ditemukan.' });
    }

    const cur = existing[0];
    const title = req.body.title !== undefined ? String(req.body.title).trim() : cur.title;
    if (!title) {
      if (req.file) safeDeleteUploadedFile(`/uploads/audio/${req.file.filename}`);
      return res.status(400).json({ message: 'Judul audio tidak boleh kosong.' });
    }

    const type = req.body.type !== undefined ? String(req.body.type).trim() : cur.type;
    if (!VALID_TYPES.has(type)) {
      if (req.file) safeDeleteUploadedFile(`/uploads/audio/${req.file.filename}`);
      return res.status(400).json({
        message: 'Tipe audio tidak valid. Pilih: adzan_regular, adzan_subuh, tarhim, atau murotal.'
      });
    }

    const durationSeconds =
      req.body.duration_seconds !== undefined && req.body.duration_seconds !== ''
        ? Math.max(0, Math.round(Number(req.body.duration_seconds) || 0))
        : cur.duration_seconds;

    let filePath = cur.file_path;
    let originalName = cur.original_name;
    let mimeType = cur.mime_type;
    let fileSize = cur.file_size;

    if (req.file) {
      filePath = `/uploads/audio/${req.file.filename}`;
      originalName = req.file.originalname || req.file.filename;
      mimeType = req.file.mimetype || 'audio/mpeg';
      fileSize = req.file.size || 0;
    }

    await pool.query(
      `UPDATE audio_files
       SET title = ?, type = ?, duration_seconds = ?, file_path = ?, original_name = ?, mime_type = ?, file_size = ?
       WHERE id = ? AND mosque_id = ?`,
      [title, type, durationSeconds, filePath, originalName, mimeType, fileSize, id, req.user.mosqueId]
    );

    if (req.file && cur.file_path && cur.file_path !== filePath) {
      safeDeleteUploadedFile(cur.file_path);
    }

    const setAsActive = req.body.set_as_active === '1' || req.body.set_as_active === 'true' || req.body.set_as_active === true;
    if (setAsActive && type === 'adzan_regular') {
      await pool.query('UPDATE mosques SET active_adzan_audio_id = ? WHERE id = ?', [id, req.user.mosqueId]);
    } else if (setAsActive && type === 'adzan_subuh') {
      await pool.query('UPDATE mosques SET active_adzan_subuh_audio_id = ? WHERE id = ?', [id, req.user.mosqueId]);
    }

    res.json({
      message: 'Data file audio berhasil diperbarui.',
      audio: {
        ...cur,
        title,
        type,
        duration_seconds: durationSeconds,
        file_path: filePath,
        original_name: originalName,
        mime_type: mimeType,
        file_size: fileSize
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/audio/:id
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      'SELECT id, file_path FROM audio_files WHERE id = ? AND mosque_id = ? LIMIT 1',
      [id, req.user.mosqueId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: 'File audio tidak ditemukan.' });
    }

    await pool.query('DELETE FROM audio_files WHERE id = ? AND mosque_id = ?', [
      id,
      req.user.mosqueId
    ]);
    safeDeleteUploadedFile(rows[0].file_path);

    res.json({ message: 'File audio berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
