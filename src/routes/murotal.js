const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function normalizePlayTime(value) {
  const s = String(value || '').trim();
  if (/^\d{2}:\d{2}$/.test(s)) return `${s}:00`;
  if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
  return null;
}

function normalizeDaysOfWeek(value) {
  const raw = Array.isArray(value) ? value.join(',') : String(value || '');
  const nums = raw
    .split(',')
    .map((x) => x.trim())
    .filter((x) => /^[0-6]$/.test(x));
  const unique = [...new Set(nums)].sort();
  return unique.length ? unique.join(',') : null;
}

/**
 * GET /api/murotal
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT ms.id, ms.mosque_id, ms.audio_file_id, ms.title, ms.play_time,
              ms.play_duration_seconds, ms.days_of_week, ms.is_enabled, ms.created_at,
              af.title AS audio_title, af.file_path, af.type AS audio_type,
              af.duration_seconds AS audio_duration_seconds
       FROM murotal_schedules ms
       INNER JOIN audio_files af ON af.id = ms.audio_file_id
       WHERE ms.mosque_id = ?
       ORDER BY ms.play_time ASC, ms.id ASC`,
      [req.user.mosqueId]
    );
    res.json({ schedules: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/murotal
 */
router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const audioFileId = Number(req.body.audio_file_id);
    const title = String(req.body.title || '').trim();
    const playTime = normalizePlayTime(req.body.play_time);
    const playDurationSeconds = Math.max(0, Math.round(Number(req.body.play_duration_seconds) || 0));
    const daysOfWeek = normalizeDaysOfWeek(req.body.days_of_week ?? '0,1,2,3,4,5,6');
    const isEnabled = req.body.is_enabled === false || req.body.is_enabled === 0 ? 0 : 1;

    if (!audioFileId || !title || !playTime || !daysOfWeek) {
      return res.status(400).json({
        message: 'File audio, judul jadwal, jam putar (HH:mm), dan hari aktif wajib diisi.'
      });
    }

    const [audioCheck] = await pool.query(
      'SELECT id FROM audio_files WHERE id = ? AND mosque_id = ? LIMIT 1',
      [audioFileId, req.user.mosqueId]
    );
    if (!audioCheck.length) {
      return res.status(400).json({ message: 'File audio tidak ditemukan untuk masjid ini.' });
    }

    const [result] = await pool.query(
      `INSERT INTO murotal_schedules (mosque_id, audio_file_id, title, play_time, play_duration_seconds, days_of_week, is_enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.mosqueId, audioFileId, title, playTime, playDurationSeconds, daysOfWeek, isEnabled]
    );

    res.status(201).json({
      message: 'Jadwal murotal berhasil ditambahkan.',
      schedule: {
        id: result.insertId,
        mosque_id: req.user.mosqueId,
        audio_file_id: audioFileId,
        title,
        play_time: playTime,
        play_duration_seconds: playDurationSeconds,
        days_of_week: daysOfWeek,
        is_enabled: isEnabled
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/murotal/:id
 */
router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query(
      'SELECT * FROM murotal_schedules WHERE id = ? AND mosque_id = ? LIMIT 1',
      [id, req.user.mosqueId]
    );
    if (!existing.length) {
      return res.status(404).json({ message: 'Jadwal murotal tidak ditemukan.' });
    }

    const cur = existing[0];
    const audioFileId = req.body.audio_file_id !== undefined ? Number(req.body.audio_file_id) : cur.audio_file_id;
    const title = req.body.title !== undefined ? String(req.body.title).trim() : cur.title;
    const playTime = req.body.play_time !== undefined ? normalizePlayTime(req.body.play_time) : cur.play_time;
    const playDurationSeconds =
      req.body.play_duration_seconds !== undefined && req.body.play_duration_seconds !== ''
        ? Math.max(0, Math.round(Number(req.body.play_duration_seconds) || 0))
        : Number(cur.play_duration_seconds || 0);
    const daysOfWeek =
      req.body.days_of_week !== undefined ? normalizeDaysOfWeek(req.body.days_of_week) : cur.days_of_week;
    const isEnabled =
      req.body.is_enabled !== undefined ? (req.body.is_enabled ? 1 : 0) : cur.is_enabled;

    if (!title || !playTime || !daysOfWeek) {
      return res.status(400).json({ message: 'Judul, jam putar, dan hari aktif tidak valid.' });
    }

    if (audioFileId !== cur.audio_file_id) {
      const [audioCheck] = await pool.query(
        'SELECT id FROM audio_files WHERE id = ? AND mosque_id = ? LIMIT 1',
        [audioFileId, req.user.mosqueId]
      );
      if (!audioCheck.length) {
        return res.status(400).json({ message: 'File audio tidak valid untuk masjid ini.' });
      }
    }

    await pool.query(
      `UPDATE murotal_schedules
       SET audio_file_id = ?, title = ?, play_time = ?, play_duration_seconds = ?, days_of_week = ?, is_enabled = ?
       WHERE id = ? AND mosque_id = ?`,
      [audioFileId, title, playTime, playDurationSeconds, daysOfWeek, isEnabled, id, req.user.mosqueId]
    );

    res.json({
      message: 'Jadwal murotal berhasil diperbarui.',
      schedule: {
        ...cur,
        audio_file_id: audioFileId,
        title,
        play_time: playTime,
        play_duration_seconds: playDurationSeconds,
        days_of_week: daysOfWeek,
        is_enabled: isEnabled
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/murotal/:id
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query(
      'DELETE FROM murotal_schedules WHERE id = ? AND mosque_id = ?',
      [id, req.user.mosqueId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Jadwal murotal tidak ditemukan.' });
    }
    res.json({ message: 'Jadwal murotal berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
