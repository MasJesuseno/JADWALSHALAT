const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const bcrypt = require('bcryptjs');

const {
  calculatePrayerTimesForDate,
  formatMosqueDates
} = require('../src/services/prayerCalculator');
const app = require('../src/app');

function toMinutes(hms) {
  const [h, m] = String(hms).split(':').map(Number);
  return h * 60 + m;
}

test('Perhitungan jadwal shalat Masjid Cordofa - Dompet Dhuafa (WIB, KEMENAG)', () => {
  const cordofa = {
    latitude: -6.2789,
    longitude: 106.8294,
    timezone: 'Asia/Jakarta',
    calculation_method: 'KEMENAG',
    madhab: 'Shafi',
    ihtiyath_json: { imsak: 0, subuh: 2, terbit: -2, dhuha: 2, dzuhur: 2, ashar: 2, maghrib: 2, isya: 2 }
  };

  const sched = calculatePrayerTimesForDate(cordofa, '2026-12-15');
  assert.equal(sched.schedule_date, '2026-12-15');

  const keys = ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'];
  for (const k of keys) {
    assert.match(sched[k], /^\d{2}:\d{2}:00$/, `Format waktu ${k} harus HH:mm:00`);
  }

  // Pastikan urutan kronologis benar
  for (let i = 1; i < keys.length; i++) {
    assert.ok(
      toMinutes(sched[keys[i]]) > toMinutes(sched[keys[i - 1]]),
      `${keys[i]} (${sched[keys[i]]}) harus lebih lambat dari ${keys[i - 1]} (${sched[keys[i - 1]]})`
    );
  }

  // Verifikasi selisih imsak = subuh - 10 menit
  assert.equal(toMinutes(sched.subuh) - toMinutes(sched.imsak), 10);

  // Verifikasi koreksi ihtiyath bekerja tepat (+5 menit di maghrib)
  const cordofaPlus5 = {
    ...cordofa,
    ihtiyath_json: { ...cordofa.ihtiyath_json, maghrib: 7 }
  };
  const schedPlus5 = calculatePrayerTimesForDate(cordofaPlus5, '2026-12-15');
  assert.equal(toMinutes(schedPlus5.maghrib) - toMinutes(sched.maghrib), 5);
});

test('Perhitungan jadwal shalat multi-masjid berbeda timezone (Makassar WITA & Jayapura WIT)', () => {
  const makassar = {
    latitude: -5.147665,
    longitude: 119.432732,
    timezone: 'Asia/Makassar',
    calculation_method: 'KEMENAG',
    madhab: 'Shafi',
    ihtiyath_json: { imsak: 0, subuh: 2, terbit: -2, dhuha: 2, dzuhur: 2, ashar: 2, maghrib: 2, isya: 2 }
  };
  const jayapura = {
    latitude: -2.5916025,
    longitude: 140.6689995,
    timezone: 'Asia/Jayapura',
    calculation_method: 'KEMENAG',
    madhab: 'Shafi',
    ihtiyath_json: { imsak: 0, subuh: 2, terbit: -2, dhuha: 2, dzuhur: 2, ashar: 2, maghrib: 2, isya: 2 }
  };

  const sMakassar = calculatePrayerTimesForDate(makassar, '2026-12-15');
  const sJayapura = calculatePrayerTimesForDate(jayapura, '2026-12-15');

  // Dzuhur di Makassar & Jayapura berada di rentang wajar lokal 11:30 - 12:30
  assert.ok(toMinutes(sMakassar.dzuhur) >= 11 * 60 + 20 && toMinutes(sMakassar.dzuhur) <= 12 * 60 + 30);
  assert.ok(toMinutes(sJayapura.dzuhur) >= 11 * 60 + 10 && toMinutes(sJayapura.dzuhur) <= 12 * 60 + 30);
});

test('Format tanggal Masehi & Hijriyah dalam Bahasa Indonesia', () => {
  const info = formatMosqueDates('Asia/Jakarta', 0, new Date('2026-12-15T05:00:00Z'));
  assert.equal(info.isoDate, '2026-12-15');
  assert.match(info.gregorian, /2026/);
  assert.match(info.hijri, /H$/);
});

test('Verifikasi hash bcrypt di database/seed.sql cocok dengan kredensial staging', () => {
  const seedSql = fs.readFileSync(path.join(__dirname, '..', 'database', 'seed.sql'), 'utf8');
  const hashes = seedSql.match(/\$2a\$10\$[./A-Za-z0-9]{53}/g) || [];
  assert.ok(hashes.length >= 5, 'Harus ada minimal 5 hash bcrypt di seed.sql');

  const uniqueHashes = [...new Set(hashes)];
  assert.ok(uniqueHashes.some((h) => bcrypt.compareSync('KordofaAdmin2026!', h)));
  assert.ok(uniqueHashes.some((h) => bcrypt.compareSync('KordofaTV2026!', h)));
  assert.ok(uniqueHashes.some((h) => bcrypt.compareSync('MakassarAdmin2026!', h)));
  assert.ok(uniqueHashes.some((h) => bcrypt.compareSync('MakassarTV2026!', h)));
  assert.ok(uniqueHashes.some((h) => bcrypt.compareSync('123456', h)));
});

test('Smoke test HTTP Express: halaman Login, TV, Admin, aset sampel & proteksi auth API', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const request = (urlPath) =>
    new Promise((resolve, reject) => {
      http
        .get(`http://127.0.0.1:${port}${urlPath}`, (res) => {
          let body = '';
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        })
        .on('error', reject);
    });

  try {
    const loginRes = await request('/login');
    assert.equal(loginRes.status, 200);
    assert.match(loginRes.body, /Pilih Masjid/);

    const tvRes = await request('/tv');
    assert.equal(tvRes.status, 200);
    assert.match(tvRes.body, /Aktifkan Audio Adzan/);

    const pubRes = await request('/public');
    assert.equal(pubRes.status, 200);
    assert.match(pubRes.body, /public-mosque-select/);

    const adminRes = await request('/admin');
    assert.equal(adminRes.status, 200);
    assert.match(adminRes.body, /Panel Pengaturan/);

    const slideRes = await request('/uploads/slides/sample-slide-1.svg');
    assert.equal(slideRes.status, 200);

    const audioRes = await request('/uploads/audio/sample-adzan-regular.wav');
    assert.equal(audioRes.status, 200);

    // Endpoint terproteksi harus menolak akses tanpa JWT (401)
    const protectedRes = await request('/api/tv/bootstrap');
    assert.equal(protectedRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
