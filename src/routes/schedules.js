const express = require('express');
const { DateTime } = require('luxon');
const { pool, parseJsonField } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const {
  DEFAULT_IHTIYATH,
  calculatePrayerTimesForDate,
  formatMosqueDates,
  getOrCacheDailySchedule,
  syncPrayerSchedulesToDb
} = require('../services/prayerCalculator');

const router = express.Router();

async function getActiveMosque(mosqueId) {
  const [rows] = await pool.query('SELECT * FROM mosques WHERE id = ? LIMIT 1', [mosqueId]);
  if (!rows.length) return null;
  const m = rows[0];
  m.ihtiyath_json = parseJsonField(m.ihtiyath_json, DEFAULT_IHTIYATH);
  return m;
}

/**
 * GET /api/schedules/today
 */
router.get('/today', authenticate, async (req, res, next) => {
  try {
    const mosque = await getActiveMosque(req.user.mosqueId);
    if (!mosque) return res.status(404).json({ message: 'Masjid tidak ditemukan.' });

    const tz = mosque.timezone || 'Asia/Jakarta';
    const dateInfo = formatMosqueDates(tz, mosque.hijri_offset);
    const schedule = await getOrCacheDailySchedule(mosque, dateInfo.isoDate);

    res.json({ dateInfo, schedule });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/schedules/month?year=2026&month=12
 * Menampilkan jadwal 1 bulan penuh (gabungan cache MySQL + hasil hitung otomatis)
 */
router.get('/month', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const mosque = await getActiveMosque(req.user.mosqueId);
    if (!mosque) return res.status(404).json({ message: 'Masjid tidak ditemukan.' });

    const tz = mosque.timezone || 'Asia/Jakarta';
    const nowDt = DateTime.now().setZone(tz);
    const year = Number(req.query.year) || nowDt.year;
    const month = Number(req.query.month) || nowDt.month;

    const firstDay = DateTime.fromObject({ year, month, day: 1 }, { zone: tz });
    if (!firstDay.isValid) {
      return res.status(400).json({ message: 'Parameter tahun/bulan tidak valid.' });
    }

    const startIso = firstDay.toISODate();
    const endIso = firstDay.endOf('month').toISODate();

    const [cachedRows] = await pool.query(
      `SELECT id, DATE_FORMAT(schedule_date, '%Y-%m-%d') AS schedule_date,
              imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya, is_manual_override
       FROM prayer_schedules
       WHERE mosque_id = ? AND schedule_date BETWEEN ? AND ?
       ORDER BY schedule_date ASC`,
      [mosque.id, startIso, endIso]
    );

    const byDate = new Map(cachedRows.map((r) => [r.schedule_date, { ...r, is_cached: true }]));
    const days = [];
    for (let d = 1; d <= firstDay.daysInMonth; d++) {
      const iso = firstDay.set({ day: d }).toISODate();
      if (byDate.has(iso)) {
        days.push(byDate.get(iso));
      } else {
        days.push({ ...calculatePrayerTimesForDate(mosque, iso), is_cached: false });
      }
    }

    res.json({
      year,
      month,
      timezone: tz,
      method: mosque.calculation_method,
      days
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/schedules/sync
 * Sinkronisasi & simpan jadwal shalat ke MySQL `prayer_schedules`
 * Body: { start_date?, days?: 30|90|365, overwrite_manual?: false }
 */
router.post('/sync', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const mosque = await getActiveMosque(req.user.mosqueId);
    if (!mosque) return res.status(404).json({ message: 'Masjid tidak ditemukan.' });

    const { start_date = null, days = 30, overwrite_manual = false } = req.body || {};
    const result = await syncPrayerSchedulesToDb(mosque, start_date, days, Boolean(overwrite_manual));

    res.json({
      message: `Berhasil menyinkronkan ${result.syncedDays} hari jadwal shalat (${result.startDate} s/d ${result.endDate}) ke database MySQL.`,
      ...result
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/schedules/:date
 * Edit/override manual jadwal shalat tanggal tertentu (YYYY-MM-DD)
 */
router.put('/:date', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const dateStr = String(req.params.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return res.status(400).json({ message: 'Format tanggal harus YYYY-MM-DD.' });
    }

    const normalizeTime = (v) => {
      const s = String(v || '').trim();
      if (/^\d{2}:\d{2}$/.test(s)) return `${s}:00`;
      if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
      return null;
    };

    const fields = ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'];
    const times = {};
    for (const f of fields) {
      const norm = normalizeTime(req.body[f]);
      if (!norm) {
        return res.status(400).json({ message: `Format waktu ${f} harus HH:mm atau HH:mm:ss.` });
      }
      times[f] = norm;
    }

    await pool.query(
      `INSERT INTO prayer_schedules
        (mosque_id, schedule_date, imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya, is_manual_override)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
        imsak = VALUES(imsak), subuh = VALUES(subuh), terbit = VALUES(terbit),
        dhuha = VALUES(dhuha), dzuhur = VALUES(dzuhur), ashar = VALUES(ashar),
        maghrib = VALUES(maghrib), isya = VALUES(isya), is_manual_override = 1`,
      [
        req.user.mosqueId,
        dateStr,
        times.imsak,
        times.subuh,
        times.terbit,
        times.dhuha,
        times.dzuhur,
        times.ashar,
        times.maghrib,
        times.isya
      ]
    );

    res.json({
      message: `Jadwal tanggal ${dateStr} berhasil disimpan secara manual.`,
      schedule: { schedule_date: dateStr, ...times, is_manual_override: 1 }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/schedules/:date
 * Hapus override manual pada tanggal tertentu lalu hitung ulang otomatis
 */
router.delete('/:date', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const dateStr = String(req.params.date || '');
    await pool.query(
      'DELETE FROM prayer_schedules WHERE mosque_id = ? AND schedule_date = ?',
      [req.user.mosqueId, dateStr]
    );
    const mosque = await getActiveMosque(req.user.mosqueId);
    const schedule = await getOrCacheDailySchedule(mosque, dateStr);
    res.json({
      message: `Jadwal tanggal ${dateStr} dikembalikan ke perhitungan otomatis.`,
      schedule
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
