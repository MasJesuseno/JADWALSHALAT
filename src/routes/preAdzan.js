const express = require('express');
const { pool } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const VALID_PRAYER_KEYS = new Set(['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya']);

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
 * GET /api/pre-adzan
 * Daftar jadwal Tarhim / audio sebelum adzan untuk masjid aktif
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT pa.id, pa.mosque_id, pa.audio_file_id, pa.title, pa.prayer_key,
              pa.minutes_before, pa.play_duration_seconds, pa.days_of_week, pa.is_enabled, pa.created_at,
              af.title AS audio_title, af.file_path, af.type AS audio_type,
              af.duration_seconds AS audio_duration_seconds
       FROM pre_adzan_schedules pa
       INNER JOIN audio_files af ON af.id = pa.audio_file_id
       WHERE pa.mosque_id = ?
       ORDER BY FIELD(pa.prayer_key, 'subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'), pa.minutes_before DESC, pa.id ASC`,
      [req.user.mosqueId]
    );
    res.json({ schedules: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/pre-adzan
 */
router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const audioFileId = Number(req.body.audio_file_id);
    const title = String(req.body.title || '').trim();
    const prayerKey = String(req.body.prayer_key || '').trim().toLowerCase();
    const minutesBefore = Math.min(Math.max(Math.round(Number(req.body.minutes_before) || 0), 1), 120);
    const playDurationSeconds = Math.max(0, Math.round(Number(req.body.play_duration_seconds) || 0));
    const daysOfWeek = normalizeDaysOfWeek(req.body.days_of_week ?? '0,1,2,3,4,5,6');
    const isEnabled = req.body.is_enabled === false || req.body.is_enabled === 0 ? 0 : 1;

    if (!audioFileId || !title || !VALID_PRAYER_KEYS.has(prayerKey) || !daysOfWeek) {
      return res.status(400).json({
        message: 'Audio, judul jadwal, waktu adzan tujuan (subuh/dzuhur/ashar/maghrib/isya), dan hari aktif wajib diisi.'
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
      `INSERT INTO pre_adzan_schedules
        (mosque_id, audio_file_id, title, prayer_key, minutes_before, play_duration_seconds, days_of_week, is_enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.mosqueId, audioFileId, title, prayerKey, minutesBefore, playDurationSeconds, daysOfWeek, isEnabled]
    );

    res.status(201).json({
      message: 'Jadwal Tarhim / audio sebelum adzan berhasil ditambahkan.',
      schedule: {
        id: result.insertId,
        mosque_id: req.user.mosqueId,
        audio_file_id: audioFileId,
        title,
        prayer_key: prayerKey,
        minutes_before: minutesBefore,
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
 * PUT /api/pre-adzan/:id
 */
router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [existing] = await pool.query(
      'SELECT * FROM pre_adzan_schedules WHERE id = ? AND mosque_id = ? LIMIT 1',
      [id, req.user.mosqueId]
    );
    if (!existing.length) {
      return res.status(404).json({ message: 'Jadwal Tarhim tidak ditemukan.' });
    }

    const cur = existing[0];
    const audioFileId = req.body.audio_file_id !== undefined ? Number(req.body.audio_file_id) : cur.audio_file_id;
    const title = req.body.title !== undefined ? String(req.body.title).trim() : cur.title;
    const prayerKey =
      req.body.prayer_key !== undefined ? String(req.body.prayer_key).trim().toLowerCase() : cur.prayer_key;
    const minutesBefore =
      req.body.minutes_before !== undefined
        ? Math.min(Math.max(Math.round(Number(req.body.minutes_before) || 0), 1), 120)
        : Number(cur.minutes_before);
    const playDurationSeconds =
      req.body.play_duration_seconds !== undefined && req.body.play_duration_seconds !== ''
        ? Math.max(0, Math.round(Number(req.body.play_duration_seconds) || 0))
        : Number(cur.play_duration_seconds || 0);
    const daysOfWeek =
      req.body.days_of_week !== undefined ? normalizeDaysOfWeek(req.body.days_of_week) : cur.days_of_week;
    const isEnabled =
      req.body.is_enabled !== undefined ? (req.body.is_enabled ? 1 : 0) : cur.is_enabled;

    if (!title || !VALID_PRAYER_KEYS.has(prayerKey) || !daysOfWeek) {
      return res.status(400).json({ message: 'Judul, waktu adzan tujuan, atau hari aktif tidak valid.' });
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
      `UPDATE pre_adzan_schedules
       SET audio_file_id = ?, title = ?, prayer_key = ?, minutes_before = ?,
           play_duration_seconds = ?, days_of_week = ?, is_enabled = ?
       WHERE id = ? AND mosque_id = ?`,
      [audioFileId, title, prayerKey, minutesBefore, playDurationSeconds, daysOfWeek, isEnabled, id, req.user.mosqueId]
    );

    res.json({
      message: 'Jadwal Tarhim / audio sebelum adzan berhasil diperbarui.',
      schedule: {
        ...cur,
        audio_file_id: audioFileId,
        title,
        prayer_key: prayerKey,
        minutes_before: minutesBefore,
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
 * DELETE /api/pre-adzan/:id
 */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query(
      'DELETE FROM pre_adzan_schedules WHERE id = ? AND mosque_id = ?',
      [id, req.user.mosqueId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Jadwal Tarhim tidak ditemukan.' });
    }
    res.json({ message: 'Jadwal Tarhim berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
