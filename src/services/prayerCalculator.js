const adhan = require('adhan');
const { DateTime } = require('luxon');
const { pool, parseJsonField } = require('../config/db');

const DEFAULT_IHTIYATH = {
  imsak: 0,
  subuh: 2,
  terbit: -2,
  dhuha: 2,
  dzuhur: 2,
  ashar: 2,
  maghrib: 2,
  isya: 2
};

const DEFAULT_IQOMAH = {
  subuh: 12,
  dzuhur: 10,
  ashar: 10,
  maghrib: 7,
  isya: 10
};

const SUPPORTED_METHODS = [
  { id: 'KEMENAG', label: 'Kemenag RI / MABIMS (Subuh 20°, Isya 18°)' },
  { id: 'Singapore', label: 'MUIS Singapura (Subuh 20°, Isya 18°)' },
  { id: 'MuslimWorldLeague', label: 'Muslim World League (Subuh 18°, Isya 17°)' },
  { id: 'UmmAlQura', label: 'Umm Al-Qura Makkah' },
  { id: 'Egyptian', label: 'Egyptian General Authority (Subuh 19.5°, Isya 17.5°)' },
  { id: 'Karachi', label: 'University of Islamic Sciences, Karachi' },
  { id: 'NorthAmerica', label: 'ISNA (North America)' },
  { id: 'Dubai', label: 'Dubai' },
  { id: 'Qatar', label: 'Qatar' },
  { id: 'Kuwait', label: 'Kuwait' },
  { id: 'MoonsightingCommittee', label: 'Moonsighting Committee' }
];

const SUPPORTED_TIMEZONES = [
  { id: 'Asia/Jakarta', label: 'WIB - Asia/Jakarta (UTC+7)' },
  { id: 'Asia/Pontianak', label: 'WIB - Asia/Pontianak (UTC+7)' },
  { id: 'Asia/Makassar', label: 'WITA - Asia/Makassar (UTC+8)' },
  { id: 'Asia/Jayapura', label: 'WIT - Asia/Jayapura (UTC+9)' },
  { id: 'Asia/Singapore', label: 'SGT - Asia/Singapore (UTC+8)' },
  { id: 'Asia/Kuala_Lumpur', label: 'MYT - Asia/Kuala_Lumpur (UTC+8)' }
];

const HIJRI_MONTHS_ID = [
  'Muharram',
  'Safar',
  'Rabiul Awal',
  'Rabiul Akhir',
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rajab',
  "Sya'ban",
  'Ramadhan',
  'Syawal',
  "Dzulqa'dah",
  'Dzulhijjah'
];

function getCalculationParams(methodName, madhabName = 'Shafi') {
  let params;
  switch (methodName) {
    case 'KEMENAG':
    case 'Singapore':
      // Standar Kemenag RI / MABIMS: Fajr 20 derajat, Isha 18 derajat
      params = adhan.CalculationMethod.Singapore();
      break;
    case 'MuslimWorldLeague':
      params = adhan.CalculationMethod.MuslimWorldLeague();
      break;
    case 'UmmAlQura':
      params = adhan.CalculationMethod.UmmAlQura();
      break;
    case 'Egyptian':
      params = adhan.CalculationMethod.Egyptian();
      break;
    case 'Karachi':
      params = adhan.CalculationMethod.Karachi();
      break;
    case 'NorthAmerica':
    case 'ISNA':
      params = adhan.CalculationMethod.NorthAmerica();
      break;
    case 'Dubai':
      params = adhan.CalculationMethod.Dubai();
      break;
    case 'Qatar':
      params = adhan.CalculationMethod.Qatar();
      break;
    case 'Kuwait':
      params = adhan.CalculationMethod.Kuwait();
      break;
    case 'MoonsightingCommittee':
      params = adhan.CalculationMethod.MoonsightingCommittee();
      break;
    default:
      params = adhan.CalculationMethod.Singapore();
      break;
  }

  params.madhab =
    String(madhabName).toLowerCase() === 'hanafi'
      ? adhan.Madhab.Hanafi
      : adhan.Madhab.Shafi;

  return params;
}

/**
 * Hitung jadwal shalat 1 hari untuk objek masjid pada tanggal YYYY-MM-DD
 */
function calculatePrayerTimesForDate(mosque, dateStr) {
  const tz = mosque.timezone || 'Asia/Jakarta';
  const dt = DateTime.fromISO(dateStr, { zone: tz });
  if (!dt.isValid) {
    throw new Error(`Tanggal tidak valid: ${dateStr}`);
  }

  const lat = Number(mosque.latitude);
  const lng = Number(mosque.longitude);
  const coordinates = new adhan.Coordinates(lat, lng);
  const params = getCalculationParams(mosque.calculation_method, mosque.madhab);

  const ihtiyath = parseJsonField(mosque.ihtiyath_json, DEFAULT_IHTIYATH);

  // Gunakan tanggal kalender lokal (tahun, bulan-1, hari) untuk adhan
  const jsDate = new Date(dt.year, dt.month - 1, dt.day);
  const pt = new adhan.PrayerTimes(coordinates, jsDate, params);

  const applyMinutes = (dateObj, minutesDelta) => {
    const m = Number(minutesDelta || 0);
    return DateTime.fromJSDate(dateObj, { zone: tz })
      .plus({ minutes: m })
      .set({ second: 0, millisecond: 0 });
  };

  const subuhDt = applyMinutes(pt.fajr, ihtiyath.subuh);
  const imsakDt = subuhDt.minus({ minutes: 10 }).plus({ minutes: Number(ihtiyath.imsak || 0) });
  const terbitDt = applyMinutes(pt.sunrise, ihtiyath.terbit);
  // Waktu Dhuha: Syuruq + 20 menit (+ koreksi ihtiyath dhuha)
  const dhuhaDt = DateTime.fromJSDate(pt.sunrise, { zone: tz })
    .plus({ minutes: 20 + Number(ihtiyath.dhuha || 0) })
    .set({ second: 0, millisecond: 0 });
  const dzuhurDt = applyMinutes(pt.dhuhr, ihtiyath.dzuhur);
  const asharDt = applyMinutes(pt.asr, ihtiyath.ashar);
  const maghribDt = applyMinutes(pt.maghrib, ihtiyath.maghrib);
  const isyaDt = applyMinutes(pt.isha, ihtiyath.isya);

  return {
    schedule_date: dt.toISODate(),
    imsak: imsakDt.toFormat('HH:mm:ss'),
    subuh: subuhDt.toFormat('HH:mm:ss'),
    terbit: terbitDt.toFormat('HH:mm:ss'),
    dhuha: dhuhaDt.toFormat('HH:mm:ss'),
    dzuhur: dzuhurDt.toFormat('HH:mm:ss'),
    ashar: asharDt.toFormat('HH:mm:ss'),
    maghrib: maghribDt.toFormat('HH:mm:ss'),
    isya: isyaDt.toFormat('HH:mm:ss'),
    is_manual_override: 0
  };
}

/**
 * Format tanggal Masehi & Hijriyah dalam Bahasa Indonesia sesuai timezone masjid
 */
function formatMosqueDates(timezone = 'Asia/Jakarta', hijriOffset = 0, baseDate = new Date()) {
  const dt = DateTime.fromJSDate(baseDate, { zone: timezone });

  // Format Masehi Bahasa Indonesia
  const gregorianFormatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(baseDate);

  // Format Hijriyah (Umm al-Qura) + offset hari
  const hijriBase = dt.plus({ days: Number(hijriOffset || 0) }).toJSDate();
  let hijriFormatted = '';
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      timeZone: timezone,
      day: 'numeric',
      month: 'numeric',
      year: 'numeric'
    }).formatToParts(hijriBase);

    const dayPart = parts.find((p) => p.type === 'day')?.value || '';
    const monthPart = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const yearPart = parts.find((p) => p.type === 'year')?.value || '';
    const monthName = HIJRI_MONTHS_ID[monthPart - 1] || HIJRI_MONTHS_ID[0];
    hijriFormatted = `${dayPart} ${monthName} ${yearPart} H`;
  } catch {
    hijriFormatted = new Intl.DateTimeFormat('id-ID-u-ca-islamic', {
      timeZone: timezone,
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(hijriBase);
  }

  return {
    isoDate: dt.toISODate(),
    time: dt.toFormat('HH:mm:ss'),
    dayOfWeek: dt.weekday % 7, // 0=Minggu, 1=Senin, ..., 5=Jumat, 6=Sabtu
    gregorian: gregorianFormatted,
    hijri: hijriFormatted
  };
}

/**
 * Ambil jadwal 1 hari dari tabel cache `prayer_schedules`; jika belum ada, hitung & simpan ke MySQL.
 */
async function getOrCacheDailySchedule(mosque, dateStr) {
  const [rows] = await pool.query(
    `SELECT id, mosque_id, DATE_FORMAT(schedule_date, '%Y-%m-%d') AS schedule_date,
            imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya, is_manual_override
     FROM prayer_schedules
     WHERE mosque_id = ? AND schedule_date = ?
     LIMIT 1`,
    [mosque.id, dateStr]
  );

  if (rows.length > 0) {
    return rows[0];
  }

  const calc = calculatePrayerTimesForDate(mosque, dateStr);
  await pool.query(
    `INSERT INTO prayer_schedules
      (mosque_id, schedule_date, imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya, is_manual_override)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
     ON DUPLICATE KEY UPDATE
      imsak = IF(is_manual_override = 1, imsak, VALUES(imsak)),
      subuh = IF(is_manual_override = 1, subuh, VALUES(subuh)),
      terbit = IF(is_manual_override = 1, terbit, VALUES(terbit)),
      dhuha = IF(is_manual_override = 1, dhuha, VALUES(dhuha)),
      dzuhur = IF(is_manual_override = 1, dzuhur, VALUES(dzuhur)),
      ashar = IF(is_manual_override = 1, ashar, VALUES(ashar)),
      maghrib = IF(is_manual_override = 1, maghrib, VALUES(maghrib)),
      isya = IF(is_manual_override = 1, isya, VALUES(isya))`,
    [
      mosque.id,
      calc.schedule_date,
      calc.imsak,
      calc.subuh,
      calc.terbit,
      calc.dhuha,
      calc.dzuhur,
      calc.ashar,
      calc.maghrib,
      calc.isya
    ]
  );

  return { mosque_id: mosque.id, ...calc };
}

/**
 * Sinkronisasi jadwal shalat untuk rentang hari ke MySQL (batch upsert)
 */
async function syncPrayerSchedulesToDb(mosque, startDateStr, days = 30, overwriteManual = false) {
  const tz = mosque.timezone || 'Asia/Jakarta';
  const startDt = startDateStr
    ? DateTime.fromISO(startDateStr, { zone: tz })
    : DateTime.now().setZone(tz);

  if (!startDt.isValid) {
    throw new Error('Tanggal awal sinkronisasi tidak valid.');
  }

  const totalDays = Math.min(Math.max(Number(days) || 30, 1), 366);
  const values = [];

  for (let i = 0; i < totalDays; i++) {
    const dateStr = startDt.plus({ days: i }).toISODate();
    const c = calculatePrayerTimesForDate(mosque, dateStr);
    values.push([
      mosque.id,
      c.schedule_date,
      c.imsak,
      c.subuh,
      c.terbit,
      c.dhuha,
      c.dzuhur,
      c.ashar,
      c.maghrib,
      c.isya,
      0
    ]);
  }

  const updateClause = overwriteManual
    ? `imsak = VALUES(imsak), subuh = VALUES(subuh), terbit = VALUES(terbit),
       dhuha = VALUES(dhuha), dzuhur = VALUES(dzuhur), ashar = VALUES(ashar),
       maghrib = VALUES(maghrib), isya = VALUES(isya), is_manual_override = 0`
    : `imsak = IF(is_manual_override = 1, imsak, VALUES(imsak)),
       subuh = IF(is_manual_override = 1, subuh, VALUES(subuh)),
       terbit = IF(is_manual_override = 1, terbit, VALUES(terbit)),
       dhuha = IF(is_manual_override = 1, dhuha, VALUES(dhuha)),
       dzuhur = IF(is_manual_override = 1, dzuhur, VALUES(dzuhur)),
       ashar = IF(is_manual_override = 1, ashar, VALUES(ashar)),
       maghrib = IF(is_manual_override = 1, maghrib, VALUES(maghrib)),
       isya = IF(is_manual_override = 1, isya, VALUES(isya))`;

  await pool.query(
    `INSERT INTO prayer_schedules
      (mosque_id, schedule_date, imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya, is_manual_override)
     VALUES ?
     ON DUPLICATE KEY UPDATE ${updateClause}`,
    [values]
  );

  return {
    syncedDays: totalDays,
    startDate: startDt.toISODate(),
    endDate: startDt.plus({ days: totalDays - 1 }).toISODate()
  };
}

module.exports = {
  DEFAULT_IHTIYATH,
  DEFAULT_IQOMAH,
  SUPPORTED_METHODS,
  SUPPORTED_TIMEZONES,
  calculatePrayerTimesForDate,
  formatMosqueDates,
  getOrCacheDailySchedule,
  syncPrayerSchedulesToDb
};
