const express = require('express');
const bcrypt = require('bcryptjs');
const { pool, parseJsonField } = require('../config/db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { uploadMosquePhoto, safeDeleteUploadedFile } = require('../middleware/upload');
const {
  DEFAULT_IHTIYATH,
  DEFAULT_IQOMAH,
  SUPPORTED_METHODS,
  SUPPORTED_TIMEZONES,
  syncPrayerSchedulesToDb
} = require('../services/prayerCalculator');

const router = express.Router();

/**
 * GET /api/mosque/settings
 * Pengaturan lengkap masjid aktif
 */
router.get('/settings', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, code, name, organization, photo_path, address, city, latitude, longitude, timezone,
              calculation_method, madhab, hijri_offset, ihtiyath_json, iqomah_durations_json,
              adzan_duration_seconds, slide_interval_seconds, show_audio_panel,
              bank_name, bank_account_number, bank_account_name, bank_qris_path,
              active_adzan_audio_id, active_adzan_subuh_audio_id, created_at, updated_at
       FROM mosques
       WHERE id = ?
       LIMIT 1`,
      [req.user.mosqueId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Masjid tidak ditemukan.' });
    }

    const mosque = rows[0];
    mosque.ihtiyath_json = parseJsonField(mosque.ihtiyath_json, DEFAULT_IHTIYATH);
    mosque.iqomah_durations_json = parseJsonField(mosque.iqomah_durations_json, DEFAULT_IQOMAH);

    res.json({
      mosque,
      meta: {
        methods: SUPPORTED_METHODS,
        timezones: SUPPORTED_TIMEZONES
      }
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/mosque/settings
 * Update konfigurasi lokasi, zona waktu, metode/koreksi jadwal shalat, iqomah, interval slide, & PIN
 */
router.put('/settings', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const mosqueId = req.user.mosqueId;
    const {
      name,
      organization = '',
      address = '',
      city,
      latitude,
      longitude,
      timezone = 'Asia/Jakarta',
      calculation_method = 'KEMENAG',
      madhab = 'Shafi',
      hijri_offset = 0,
      ihtiyath_json,
      iqomah_durations_json,
      adzan_duration_seconds = 180,
      slide_interval_seconds = 10,
      show_audio_panel = 1,
      bank_name = '',
      bank_account_number = '',
      bank_account_name = '',
      new_admin_pin
    } = req.body;

    if (!name || !city || latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        message: 'Nama masjid, kota, latitude, dan longitude wajib diisi.'
      });
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (Number.isNaN(latNum) || latNum < -90 || latNum > 90 || Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      return res.status(400).json({ message: 'Koordinat latitude/longitude tidak valid.' });
    }

    const cleanIhtiyath = {
      imsak: Number(ihtiyath_json?.imsak ?? DEFAULT_IHTIYATH.imsak),
      subuh: Number(ihtiyath_json?.subuh ?? DEFAULT_IHTIYATH.subuh),
      terbit: Number(ihtiyath_json?.terbit ?? DEFAULT_IHTIYATH.terbit),
      dhuha: Number(ihtiyath_json?.dhuha ?? DEFAULT_IHTIYATH.dhuha),
      dzuhur: Number(ihtiyath_json?.dzuhur ?? DEFAULT_IHTIYATH.dzuhur),
      ashar: Number(ihtiyath_json?.ashar ?? DEFAULT_IHTIYATH.ashar),
      maghrib: Number(ihtiyath_json?.maghrib ?? DEFAULT_IHTIYATH.maghrib),
      isya: Number(ihtiyath_json?.isya ?? DEFAULT_IHTIYATH.isya)
    };

    const cleanIqomah = {
      subuh: Math.max(1, Number(iqomah_durations_json?.subuh ?? DEFAULT_IQOMAH.subuh)),
      dzuhur: Math.max(1, Number(iqomah_durations_json?.dzuhur ?? DEFAULT_IQOMAH.dzuhur)),
      ashar: Math.max(1, Number(iqomah_durations_json?.ashar ?? DEFAULT_IQOMAH.ashar)),
      maghrib: Math.max(1, Number(iqomah_durations_json?.maghrib ?? DEFAULT_IQOMAH.maghrib)),
      isya: Math.max(1, Number(iqomah_durations_json?.isya ?? DEFAULT_IQOMAH.isya))
    };

    const safeSlideInterval = Math.min(Math.max(Number(slide_interval_seconds) || 10, 3), 300);
    const safeAdzanDuration = Math.min(Math.max(Number(adzan_duration_seconds) || 180, 15), 600);
    const safeShowAudioPanel = show_audio_panel === 0 || show_audio_panel === '0' || show_audio_panel === false ? 0 : 1;
    const safeHijriOffset = Math.min(Math.max(Number(hijri_offset) || 0, -2), 2);
    const safeMadhab = String(madhab) === 'Hanafi' ? 'Hanafi' : 'Shafi';

    const params = [
      String(name).trim(),
      String(organization).trim(),
      String(address).trim(),
      String(city).trim(),
      latNum,
      lngNum,
      String(timezone).trim(),
      String(calculation_method).trim(),
      safeMadhab,
      safeHijriOffset,
      JSON.stringify(cleanIhtiyath),
      JSON.stringify(cleanIqomah),
      safeAdzanDuration,
      safeSlideInterval,
      safeShowAudioPanel,
      String(bank_name || '').trim(),
      String(bank_account_number || '').trim(),
      String(bank_account_name || '').trim()
    ];

    let pinClause = '';
    if (new_admin_pin && String(new_admin_pin).trim().length >= 4) {
      const pinHash = await bcrypt.hash(String(new_admin_pin).trim(), 10);
      pinClause = ', admin_pin_hash = ?';
      params.push(pinHash);
    }

    params.push(mosqueId);

    await pool.query(
      `UPDATE mosques
       SET name = ?, organization = ?, address = ?, city = ?,
           latitude = ?, longitude = ?, timezone = ?,
           calculation_method = ?, madhab = ?, hijri_offset = ?,
           ihtiyath_json = ?, iqomah_durations_json = ?,
           adzan_duration_seconds = ?, slide_interval_seconds = ?, show_audio_panel = ?,
           bank_name = ?, bank_account_number = ?, bank_account_name = ?
           ${pinClause}
       WHERE id = ?`,
      params
    );

    // Perbarui cache jadwal 30 hari ke depan (tidak menimpa tanggal yang di-override manual)
    const [updatedRows] = await pool.query('SELECT * FROM mosques WHERE id = ? LIMIT 1', [mosqueId]);
    const updatedMosque = updatedRows[0];
    await syncPrayerSchedulesToDb(updatedMosque, null, 30, false);

    updatedMosque.ihtiyath_json = cleanIhtiyath;
    updatedMosque.iqomah_durations_json = cleanIqomah;
    delete updatedMosque.admin_pin_hash;

    res.json({
      message: 'Pengaturan masjid berhasil disimpan dan jadwal shalat 30 hari diperbarui.',
      mosque: updatedMosque
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/mosque/all
 * Daftar seluruh masjid terdaftar (untuk panel manajemen multi-masjid)
 */
router.get('/all', authenticate, requireAdmin, async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT m.id, m.code, m.name, m.organization, m.photo_path, m.city, m.latitude, m.longitude,
              m.timezone, m.calculation_method, m.is_active, m.created_at,
              (SELECT COUNT(*) FROM users u WHERE u.mosque_id = m.id) AS users_count
       FROM mosques m
       ORDER BY m.id ASC`
    );
    res.json({ mosques: rows });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/mosque/create
 * Tambah masjid baru beserta akun login awal (Admin & opsional TV Display) serta aset bawaan
 */
router.post('/create', authenticate, requireAdmin, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const {
      code,
      name,
      organization = 'Dompet Dhuafa',
      address = '',
      city,
      latitude,
      longitude,
      timezone = 'Asia/Jakarta',
      calculation_method = 'KEMENAG',
      admin_username = 'admin',
      admin_password,
      tv_username,
      tv_password,
      admin_pin = '123456'
    } = req.body;

    if (!name || !city || latitude === undefined || longitude === undefined || !admin_username || !admin_password) {
      return res.status(400).json({
        message: 'Nama masjid, kota, koordinat, username admin, dan password admin wajib diisi.'
      });
    }

    if (String(admin_password).length < 6) {
      return res.status(400).json({ message: 'Password admin minimal 6 karakter.' });
    }

    const slugCode = (
      String(code || name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || `masjid-${Date.now()}`
    ).slice(0, 60);

    const adminHash = await bcrypt.hash(String(admin_password), 10);
    const pinHash = await bcrypt.hash(String(admin_pin || '123456'), 10);

    await conn.beginTransaction();

    const [mosqueResult] = await conn.query(
      `INSERT INTO mosques
        (code, name, organization, address, city, latitude, longitude, timezone,
         calculation_method, madhab, hijri_offset, ihtiyath_json, iqomah_durations_json,
         adzan_duration_seconds, slide_interval_seconds, admin_pin_hash, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Shafi', 0, ?, ?, 180, 10, ?, 1)`,
      [
        slugCode,
        String(name).trim(),
        String(organization).trim(),
        String(address).trim(),
        String(city).trim(),
        Number(latitude),
        Number(longitude),
        String(timezone).trim(),
        String(calculation_method).trim(),
        JSON.stringify(DEFAULT_IHTIYATH),
        JSON.stringify(DEFAULT_IQOMAH),
        pinHash
      ]
    );

    const newMosqueId = mosqueResult.insertId;

    // Buat akun Admin masjid baru
    await conn.query(
      `INSERT INTO users (mosque_id, username, full_name, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 'admin', 1)`,
      [newMosqueId, String(admin_username).trim(), `Admin ${String(name).trim()}`, adminHash]
    );

    // Opsional: Buat akun TV Display masjid baru
    if (tv_username && tv_password) {
      const tvHash = await bcrypt.hash(String(tv_password), 10);
      await conn.query(
        `INSERT INTO users (mosque_id, username, full_name, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, 'tv_display', 1)`,
        [newMosqueId, String(tv_username).trim(), `Layar TV ${String(name).trim()}`, tvHash]
      );
    }

    // Berikan audio sampel default & 1 slide + 1 running text awal agar langsung siap tampil di TV
    const [adzanReg] = await conn.query(
      `INSERT INTO audio_files (mosque_id, title, type, file_path, original_name, mime_type, file_size, duration_seconds, is_active)
       VALUES (?, 'Adzan Reguler Default (Sampel)', 'adzan_regular', '/uploads/audio/sample-adzan-regular.wav', 'sample-adzan-regular.wav', 'audio/wav', 264640, 6, 1)`,
      [newMosqueId]
    );
    const [adzanSubuh] = await conn.query(
      `INSERT INTO audio_files (mosque_id, title, type, file_path, original_name, mime_type, file_size, duration_seconds, is_active)
       VALUES (?, 'Adzan Subuh Default (Sampel)', 'adzan_subuh', '/uploads/audio/sample-adzan-subuh.wav', 'sample-adzan-subuh.wav', 'audio/wav', 264642, 6, 1)`,
      [newMosqueId]
    );
    await conn.query(
      `INSERT INTO audio_files (mosque_id, title, type, file_path, original_name, mime_type, file_size, duration_seconds, is_active)
       VALUES (?, 'Murotal Default (Sampel)', 'murotal', '/uploads/audio/sample-murotal.wav', 'sample-murotal.wav', 'audio/wav', 352844, 8, 1)`,
      [newMosqueId]
    );

    await conn.query(
      `UPDATE mosques SET active_adzan_audio_id = ?, active_adzan_subuh_audio_id = ? WHERE id = ?`,
      [adzanReg.insertId, adzanSubuh.insertId, newMosqueId]
    );

    await conn.query(
      `INSERT INTO slide_photos (mosque_id, title, caption, image_path, sort_order, is_active)
       VALUES (?, ?, ?, '/uploads/slides/sample-slide-1.svg', 1, 1)`,
      [newMosqueId, `Selamat Datang di ${String(name).trim()}`, `${String(organization).trim()} • ${String(city).trim()}`]
    );

    await conn.query(
      `INSERT INTO running_texts (mosque_id, content, sort_order, is_active)
       VALUES (?, ?, 1, 1)`,
      [
        newMosqueId,
        `Selamat datang di ${String(name).trim()}${organization ? ' - ' + String(organization).trim() : ''}. Mohon menonaktifkan nada dering ponsel dan merapatkan shaf sebelum shalat berjamaah.`
      ]
    );

    await conn.commit();

    res.status(201).json({
      message: `Masjid "${String(name).trim()}" berhasil ditambahkan dan siap digunakan saat login.`,
      mosque: {
        id: newMosqueId,
        code: slugCode,
        name: String(name).trim(),
        organization: String(organization).trim(),
        city: String(city).trim(),
        timezone: String(timezone).trim()
      }
    });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Kode masjid sudah digunakan. Gunakan kode lain.' });
    }
    next(err);
  } finally {
    conn.release();
  }
});

/**
 * POST /api/mosque/photo
 * Unggah / ubah foto atau logo profil masjid aktif (multipart/form-data: photo)
 */
router.post('/photo', authenticate, requireAdmin, uploadMosquePhoto.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'File foto masjid wajib dipilih.' });
    }

    const mosqueId = req.user.mosqueId;
    const [[existing]] = await pool.query(
      'SELECT photo_path FROM mosques WHERE id = ? LIMIT 1',
      [mosqueId]
    );

    const newPhotoPath = `/uploads/mosques/${req.file.filename}`;
    await pool.query('UPDATE mosques SET photo_path = ? WHERE id = ?', [newPhotoPath, mosqueId]);

    if (existing?.photo_path) {
      safeDeleteUploadedFile(existing.photo_path);
    }

    res.json({
      message: 'Foto masjid berhasil diperbarui.',
      photo_path: newPhotoPath
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/mosque/photo
 * Hapus foto masjid kustom (kembali ke ikon default)
 */
router.delete('/photo', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const mosqueId = req.user.mosqueId;
    const [[existing]] = await pool.query(
      'SELECT photo_path FROM mosques WHERE id = ? LIMIT 1',
      [mosqueId]
    );

    await pool.query('UPDATE mosques SET photo_path = NULL WHERE id = ?', [mosqueId]);

    if (existing?.photo_path) {
      safeDeleteUploadedFile(existing.photo_path);
    }

    res.json({
      message: 'Foto masjid dikembalikan ke ikon default.',
      photo_path: null
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/mosque/qris
 * Unggah / ubah gambar QRIS masjid aktif (multipart/form-data: qris)
 */
router.post('/qris', authenticate, requireAdmin, uploadMosquePhoto.single('qris'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'File gambar QRIS wajib dipilih.' });
    }

    const mosqueId = req.user.mosqueId;
    const [[existing]] = await pool.query(
      'SELECT bank_qris_path FROM mosques WHERE id = ? LIMIT 1',
      [mosqueId]
    );

    const newQrisPath = `/uploads/mosques/${req.file.filename}`;
    await pool.query('UPDATE mosques SET bank_qris_path = ? WHERE id = ?', [newQrisPath, mosqueId]);

    if (existing?.bank_qris_path) {
      safeDeleteUploadedFile(existing.bank_qris_path);
    }

    res.json({
      message: 'Gambar QRIS berhasil diperbarui.',
      bank_qris_path: newQrisPath
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/mosque/qris
 * Hapus gambar QRIS masjid
 */
router.delete('/qris', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const mosqueId = req.user.mosqueId;
    const [[existing]] = await pool.query(
      'SELECT bank_qris_path FROM mosques WHERE id = ? LIMIT 1',
      [mosqueId]
    );

    await pool.query('UPDATE mosques SET bank_qris_path = NULL WHERE id = ?', [mosqueId]);

    if (existing?.bank_qris_path) {
      safeDeleteUploadedFile(existing.bank_qris_path);
    }

    res.json({
      message: 'Gambar QRIS berhasil dihapus.',
      bank_qris_path: null
    });
  } catch (err) {
    next(err);
  }
});

function canManageTargetMosque(reqUser, targetMosqueId) {
  return reqUser.role === 'super_admin' || Number(reqUser.mosqueId) === Number(targetMosqueId);
}

/**
 * GET /api/mosque/:id
 * Detail masjid tertentu beserta daftar akun penggunanya (untuk modal Edit Masjid)
 */
router.get('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!targetId) return res.status(400).json({ message: 'ID masjid tidak valid.' });
    if (!canManageTargetMosque(req.user, targetId)) {
      return res.status(403).json({
        message: 'Hanya Super Admin yang dapat mengelola data masjid lain.'
      });
    }

    const [rows] = await pool.query(
      `SELECT id, code, name, organization, photo_path, address, city, latitude, longitude, timezone,
              calculation_method, madhab, hijri_offset, slide_interval_seconds, adzan_duration_seconds,
              show_audio_panel, is_active, created_at, updated_at
       FROM mosques
       WHERE id = ?
       LIMIT 1`,
      [targetId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: 'Masjid tidak ditemukan.' });
    }

    const [users] = await pool.query(
      `SELECT id, mosque_id, username, full_name, role, is_active, last_login_at, created_at
       FROM users
       WHERE mosque_id = ?
       ORDER BY id ASC`,
      [targetId]
    );

    res.json({
      mosque: rows[0],
      users
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/mosque/:id
 * Ubah data masjid tertentu (nama, kode, organisasi, kota, alamat, koordinat, timezone, metode, status, PIN)
 */
router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!targetId) return res.status(400).json({ message: 'ID masjid tidak valid.' });
    if (!canManageTargetMosque(req.user, targetId)) {
      return res.status(403).json({
        message: 'Hanya Super Admin yang dapat mengubah data masjid lain.'
      });
    }

    const [existing] = await pool.query('SELECT * FROM mosques WHERE id = ? LIMIT 1', [targetId]);
    if (!existing.length) {
      return res.status(404).json({ message: 'Masjid tidak ditemukan.' });
    }

    const cur = existing[0];
    const name = req.body.name !== undefined ? String(req.body.name).trim() : cur.name;
    const code =
      req.body.code !== undefined
        ? String(req.body.code)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 60)
        : cur.code;
    const organization = req.body.organization !== undefined ? String(req.body.organization).trim() : cur.organization;
    const address = req.body.address !== undefined ? String(req.body.address).trim() : cur.address;
    const city = req.body.city !== undefined ? String(req.body.city).trim() : cur.city;
    const latNum = req.body.latitude !== undefined ? Number(req.body.latitude) : Number(cur.latitude);
    const lngNum = req.body.longitude !== undefined ? Number(req.body.longitude) : Number(cur.longitude);
    const timezone = req.body.timezone !== undefined ? String(req.body.timezone).trim() : cur.timezone;
    const calculationMethod =
      req.body.calculation_method !== undefined ? String(req.body.calculation_method).trim() : cur.calculation_method;
    const showAudioPanel =
      req.body.show_audio_panel !== undefined
        ? req.body.show_audio_panel === 0 || req.body.show_audio_panel === '0' || req.body.show_audio_panel === false
          ? 0
          : 1
        : cur.show_audio_panel ?? 1;
    const isActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : cur.is_active;

    if (!name || !code || !city) {
      return res.status(400).json({ message: 'Nama masjid, kode, dan kota wajib diisi.' });
    }
    if (Number.isNaN(latNum) || latNum < -90 || latNum > 90 || Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      return res.status(400).json({ message: 'Koordinat latitude/longitude tidak valid.' });
    }

    const params = [name, code, organization, address, city, latNum, lngNum, timezone, calculationMethod, showAudioPanel, isActive];
    let pinClause = '';
    if (req.body.new_admin_pin && String(req.body.new_admin_pin).trim().length >= 4) {
      pinClause = ', admin_pin_hash = ?';
      params.push(await bcrypt.hash(String(req.body.new_admin_pin).trim(), 10));
    }
    params.push(targetId);

    await pool.query(
      `UPDATE mosques
       SET name = ?, code = ?, organization = ?, address = ?, city = ?,
           latitude = ?, longitude = ?, timezone = ?, calculation_method = ?, show_audio_panel = ?, is_active = ?
           ${pinClause}
       WHERE id = ?`,
      params
    );

    const [[updatedMosque]] = await pool.query('SELECT * FROM mosques WHERE id = ? LIMIT 1', [targetId]);
    await syncPrayerSchedulesToDb(updatedMosque, null, 30, false);
    delete updatedMosque.admin_pin_hash;

    res.json({
      message: `Data masjid "${name}" berhasil diperbarui.`,
      mosque: updatedMosque
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Kode masjid sudah digunakan oleh masjid lain.' });
    }
    next(err);
  }
});

/**
 * POST /api/mosque/:id/users
 * Tambah akun user baru untuk masjid tertentu
 */
router.post('/:id/users', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    if (!canManageTargetMosque(req.user, targetId)) {
      return res.status(403).json({ message: 'Hanya Super Admin yang dapat menambah akun masjid lain.' });
    }

    const username = String(req.body.username || '').trim();
    const fullName = String(req.body.full_name || '').trim();
    const password = String(req.body.password || '');
    let role = String(req.body.role || 'tv_display').trim();
    if (!['tv_display', 'admin', 'super_admin'].includes(role)) role = 'tv_display';
    if (role === 'super_admin' && req.user.role !== 'super_admin') role = 'admin';

    if (!username || username.length < 3 || password.length < 6) {
      return res.status(400).json({ message: 'Username minimal 3 karakter dan password minimal 6 karakter.' });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (mosque_id, username, full_name, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [targetId, username, fullName, hash, role]
    );

    res.status(201).json({
      message: `Akun "${username}" berhasil ditambahkan.`,
      user: {
        id: result.insertId,
        mosque_id: targetId,
        username,
        full_name: fullName,
        role,
        is_active: 1
      }
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Username sudah terdaftar di masjid ini.' });
    }
    next(err);
  }
});

/**
 * PUT /api/mosque/:id/users/:userId
 * Ubah username, nama, role, status, dan/atau password akun milik masjid tertentu
 */
router.put('/:id/users/:userId', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    const userId = Number(req.params.userId);
    if (!canManageTargetMosque(req.user, targetId)) {
      return res.status(403).json({ message: 'Hanya Super Admin yang dapat mengubah akun masjid lain.' });
    }

    const [existing] = await pool.query(
      'SELECT * FROM users WHERE id = ? AND mosque_id = ? LIMIT 1',
      [userId, targetId]
    );
    if (!existing.length) {
      return res.status(404).json({ message: 'Akun pengguna tidak ditemukan di masjid ini.' });
    }

    const cur = existing[0];
    const username = req.body.username !== undefined ? String(req.body.username).trim() : cur.username;
    const fullName = req.body.full_name !== undefined ? String(req.body.full_name).trim() : cur.full_name;
    let role = req.body.role !== undefined ? String(req.body.role).trim() : cur.role;
    if (!['tv_display', 'admin', 'super_admin'].includes(role)) role = cur.role;
    if (role === 'super_admin' && req.user.role !== 'super_admin') role = cur.role;
    const isActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : cur.is_active;

    if (!username || username.length < 3) {
      return res.status(400).json({ message: 'Username minimal 3 karakter.' });
    }

    const params = [username, fullName, role, isActive];
    let pwClause = '';
    if (req.body.password !== undefined && String(req.body.password) !== '') {
      if (String(req.body.password).length < 6) {
        return res.status(400).json({ message: 'Password baru minimal 6 karakter.' });
      }
      pwClause = ', password_hash = ?';
      params.push(await bcrypt.hash(String(req.body.password), 10));
    }
    params.push(userId, targetId);

    await pool.query(
      `UPDATE users SET username = ?, full_name = ?, role = ?, is_active = ? ${pwClause}
       WHERE id = ? AND mosque_id = ?`,
      params
    );

    res.json({ message: `Akun "${username}" berhasil diperbarui.` });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Username sudah dipakai akun lain di masjid ini.' });
    }
    next(err);
  }
});

/**
 * DELETE /api/mosque/:id/users/:userId
 */
router.delete('/:id/users/:userId', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const targetId = Number(req.params.id);
    const userId = Number(req.params.userId);
    if (!canManageTargetMosque(req.user, targetId)) {
      return res.status(403).json({ message: 'Hanya Super Admin yang dapat menghapus akun masjid lain.' });
    }
    if (userId === req.user.userId) {
      return res.status(400).json({ message: 'Tidak dapat menghapus akun yang sedang login.' });
    }

    const [result] = await pool.query(
      'DELETE FROM users WHERE id = ? AND mosque_id = ?',
      [userId, targetId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Akun pengguna tidak ditemukan.' });
    }
    res.json({ message: 'Akun pengguna berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
