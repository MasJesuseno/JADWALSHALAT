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
 * Helper bersama untuk menyusun payload tampilan TV/Publik milik 1 masjid
 */
async function buildTvBootstrapPayload(mosqueId) {
  const [mosqueRows] = await pool.query(
    `SELECT id, code, name, organization, photo_path, address, city, latitude, longitude, timezone,
            calculation_method, madhab, hijri_offset, ihtiyath_json, iqomah_durations_json,
            adzan_duration_seconds, slide_interval_seconds, show_audio_panel,
            bank_name, bank_account_number, bank_account_name, bank_qris_path,
            active_adzan_audio_id, active_adzan_subuh_audio_id
     FROM mosques
     WHERE id = ? AND is_active = 1
     LIMIT 1`,
    [mosqueId]
  );

  if (mosqueRows.length === 0) {
    return null;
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
      [mosque.id]
    ),
    pool.query(
      `SELECT id, content, sort_order
       FROM running_texts
       WHERE mosque_id = ? AND is_active = 1
       ORDER BY sort_order ASC, id ASC`,
      [mosque.id]
    ),
    pool.query(
      `SELECT id, title, type, file_path, mime_type, duration_seconds
       FROM audio_files
       WHERE mosque_id = ? AND is_active = 1`,
      [mosque.id]
    ),
    pool.query(
      `SELECT ms.id, ms.title, ms.play_time, ms.play_duration_seconds, ms.days_of_week, ms.is_enabled,
              af.id AS audio_file_id, af.title AS audio_title, af.file_path, af.mime_type, af.duration_seconds
       FROM murotal_schedules ms
       INNER JOIN audio_files af ON af.id = ms.audio_file_id
       WHERE ms.mosque_id = ? AND ms.is_enabled = 1 AND af.is_active = 1
       ORDER BY ms.play_time ASC, ms.id ASC`,
      [mosque.id]
    ),
    pool.query(
      `SELECT pa.id, pa.title, pa.prayer_key, pa.minutes_before, pa.play_duration_seconds,
              pa.days_of_week, pa.is_enabled,
              af.id AS audio_file_id, af.title AS audio_title, af.file_path, af.mime_type, af.duration_seconds
       FROM pre_adzan_schedules pa
       INNER JOIN audio_files af ON af.id = pa.audio_file_id
       WHERE pa.mosque_id = ? AND pa.is_enabled = 1 AND af.is_active = 1
       ORDER BY FIELD(pa.prayer_key, 'subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'), pa.minutes_before DESC, pa.id ASC`,
      [mosque.id]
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

  return {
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
  };
}

/**
 * GET /api/tv/bootstrap (Terautentikasi JWT)
 */
router.get('/bootstrap', authenticate, async (req, res, next) => {
  try {
    const payload = await buildTvBootstrapPayload(req.user.mosqueId);
    if (!payload) {
      return res.status(404).json({ message: 'Konfigurasi masjid tidak ditemukan.' });
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

/**
 * Handler bersama untuk endpoint publik tanpa login:
 * - GET /api/tv/public
 * - GET /api/tv/public?mosque_id=1 atau ?code=cordofa-dd
 * - GET /api/tv/public/:mosqueRef (id numerik atau kode masjid)
 */
async function handlePublicBootstrap(req, res, next) {
  try {
    const [mosques] = await pool.query(
      `SELECT id, code, name, organization, photo_path, city, timezone
       FROM mosques
       WHERE is_active = 1
       ORDER BY id ASC`
    );

    if (!mosques.length) {
      return res.status(404).json({ message: 'Belum ada masjid aktif terdaftar.' });
    }

    const ref = req.params.mosqueRef || req.query.mosque_id || req.query.mosque || req.query.code;
    let selected = null;
    if (ref !== undefined && ref !== null && String(ref).trim() !== '') {
      const refStr = String(ref).trim();
      selected =
        mosques.find((m) => String(m.id) === refStr) ||
        mosques.find((m) => m.code.toLowerCase() === refStr.toLowerCase()) ||
        null;
    }

    // Jika parameter tidak ada atau tidak ditemukan, fallback ke masjid pertama (Masjid Cordofa)
    const targetMosque = selected || mosques[0];
    const payload = await buildTvBootstrapPayload(targetMosque.id);
    if (!payload) {
      return res.status(404).json({ message: 'Konfigurasi masjid tidak ditemukan.' });
    }

    res.json({
      ...payload,
      mosques
    });
  } catch (err) {
    next(err);
  }
}

router.get('/public', handlePublicBootstrap);
router.get('/public/:mosqueRef', handlePublicBootstrap);

module.exports = router;
