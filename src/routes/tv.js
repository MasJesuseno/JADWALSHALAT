const express = require('express');
const { DateTime } = require('luxon');
const { pool, parseJsonField } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const {
  DEFAULT_IHTIYATH,
  DEFAULT_IQOMAH,
  formatMosqueDates,
  getOrCacheDailySchedule
} = require('../services/prayerCalculator');

const router = express.Router();

/**
 * GET /api/tv/bootstrap
 * Mengambil seluruh data layar TV khusus untuk `req.user.mosqueId`:
 * - Konfigurasi masjid
 * - Tanggal Masehi & Hijriyah saat ini sesuai timezone masjid
 * - Jadwal shalat hari ini & besok (dari cache MySQL / hitung otomatis)
 * - File audio adzan reguler & adzan Subuh aktif
 * - Jadwal murotal yang aktif
 * - Foto slide aktif
 * - Running text aktif
 */
router.get('/bootstrap', authenticate, async (req, res, next) => {
  try {
    const mosqueId = req.user.mosqueId;

    const [mosqueRows] = await pool.query(
      `SELECT id, code, name, organization, photo_path, address, city, latitude, longitude, timezone,
              calculation_method, madhab, hijri_offset, ihtiyath_json, iqomah_durations_json,
              adzan_duration_seconds, slide_interval_seconds,
              active_adzan_audio_id, active_adzan_subuh_audio_id
       FROM mosques
       WHERE id = ? AND is_active = 1
       LIMIT 1`,
      [mosqueId]
    );

    if (mosqueRows.length === 0) {
      return res.status(404).json({ message: 'Konfigurasi masjid tidak ditemukan.' });
    }

    const mosque = mosqueRows[0];
    mosque.ihtiyath_json = parseJsonField(mosque.ihtiyath_json, DEFAULT_IHTIYATH);
    mosque.iqomah_durations_json = parseJsonField(mosque.iqomah_durations_json, DEFAULT_IQOMAH);

    const tz = mosque.timezone || 'Asia/Jakarta';
    const now = new Date();
    const nowDt = DateTime.fromJSDate(now, { zone: tz });
    const todayIso = nowDt.toISODate();
    const tomorrowIso = nowDt.plus({ days: 1 }).toISODate();

    const dateInfo = formatMosqueDates(tz, mosque.hijri_offset, now);

    const [
      todaySchedule,
      tomorrowSchedule,
      [slides],
      [runningTexts],
      [audioFiles],
      [murotalSchedules],
      [preAdzanSchedules]
    ] = await Promise.all([
      getOrCacheDailySchedule(mosque, todayIso),
      getOrCacheDailySchedule(mosque, tomorrowIso),
      pool.query(
        `SELECT id, title, caption, image_path, sort_order
         FROM slide_photos
         WHERE mosque_id = ? AND is_active = 1
         ORDER BY sort_order ASC, id ASC`,
        [mosqueId]
      ),
      pool.query(
        `SELECT id, content, sort_order
         FROM running_texts
         WHERE mosque_id = ? AND is_active = 1
         ORDER BY sort_order ASC, id ASC`,
        [mosqueId]
      ),
      pool.query(
        `SELECT id, title, type, file_path, mime_type, duration_seconds
         FROM audio_files
         WHERE mosque_id = ? AND is_active = 1`,
        [mosqueId]
      ),
      pool.query(
        `SELECT ms.id, ms.title, ms.play_time, ms.play_duration_seconds, ms.days_of_week, ms.is_enabled,
                af.id AS audio_file_id, af.title AS audio_title, af.file_path, af.mime_type, af.duration_seconds
         FROM murotal_schedules ms
         INNER JOIN audio_files af ON af.id = ms.audio_file_id
         WHERE ms.mosque_id = ? AND ms.is_enabled = 1 AND af.is_active = 1
         ORDER BY ms.play_time ASC, ms.id ASC`,
        [mosqueId]
      ),
      pool.query(
        `SELECT pa.id, pa.title, pa.prayer_key, pa.minutes_before, pa.play_duration_seconds,
                pa.days_of_week, pa.is_enabled,
                af.id AS audio_file_id, af.title AS audio_title, af.file_path, af.mime_type, af.duration_seconds
         FROM pre_adzan_schedules pa
         INNER JOIN audio_files af ON af.id = pa.audio_file_id
         WHERE pa.mosque_id = ? AND pa.is_enabled = 1 AND af.is_active = 1
         ORDER BY FIELD(pa.prayer_key, 'subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'), pa.minutes_before DESC, pa.id ASC`,
        [mosqueId]
      )
    ]);

    const activeAdzanRegular =
      audioFiles.find((a) => a.id === mosque.active_adzan_audio_id) ||
      audioFiles.find((a) => a.type === 'adzan_regular') ||
      null;

    const activeAdzanSubuh =
      audioFiles.find((a) => a.id === mosque.active_adzan_subuh_audio_id) ||
      audioFiles.find((a) => a.type === 'adzan_subuh') ||
      activeAdzanRegular;

    res.json({
      serverTimeIso: now.toISOString(),
      serverEpochMs: now.getTime(),
      dateInfo,
      mosque,
      schedules: {
        today: todaySchedule,
        tomorrow: tomorrowSchedule
      },
      audio: {
        adzanRegular: activeAdzanRegular,
        adzanSubuh: activeAdzanSubuh
      },
      murotalSchedules,
      preAdzanSchedules,
      slides,
      runningTexts
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
