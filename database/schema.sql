-- ==============================================================================
-- Skema Database MySQL: Jadwal Shalat Digital TV Masjid (Multi-Masjid)
-- Pengganti Jasma - Masjid Cordofa - Dompet Dhuafa
-- Kompatibel dengan MySQL 8.0+ / MySQL 5.7+ / MariaDB 10.4+
-- ==============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------------------------
-- 1. Tabel `mosques` (Data Induk Masjid & Konfigurasi per Masjid)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mosques` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(64) NOT NULL COMMENT 'Kode unik masjid, misal: cordofa-dd',
  `name` VARCHAR(150) NOT NULL COMMENT 'Nama masjid',
  `organization` VARCHAR(150) NOT NULL DEFAULT '' COMMENT 'Lembaga/yayasan, misal: Dompet Dhuafa',
  `photo_path` VARCHAR(255) NULL DEFAULT NULL COMMENT 'URL path foto/logo profil masjid',
  `address` VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'Alamat lengkap masjid',
  `city` VARCHAR(100) NOT NULL COMMENT 'Kota/Kabupaten',
  `latitude` DECIMAL(10, 7) NOT NULL COMMENT 'Garis lintang lokasi masjid',
  `longitude` DECIMAL(10, 7) NOT NULL COMMENT 'Garis bujur lokasi masjid',
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta' COMMENT 'IANA timezone: Asia/Jakarta, Asia/Makassar, Asia/Jayapura',
  `calculation_method` VARCHAR(50) NOT NULL DEFAULT 'KEMENAG' COMMENT 'KEMENAG, Singapore, MuslimWorldLeague, UmmAlQura, Egyptian, Karachi, ISNA',
  `madhab` ENUM('Shafi', 'Hanafi') NOT NULL DEFAULT 'Shafi',
  `hijri_offset` TINYINT NOT NULL DEFAULT 0 COMMENT 'Koreksi tanggal Hijriyah (-2 s/d +2 hari)',
  `ihtiyath_json` JSON NOT NULL COMMENT 'Koreksi menit (ihtiyath) per waktu shalat',
  `iqomah_durations_json` JSON NOT NULL COMMENT 'Durasi hitung mundur iqomah (menit) per waktu shalat',
  `adzan_duration_seconds` INT UNSIGNED NOT NULL DEFAULT 180 COMMENT 'Durasi tampilan overlay adzan (detik)',
  `slide_interval_seconds` INT UNSIGNED NOT NULL DEFAULT 10 COMMENT 'Interval pergantian foto slide (detik)',
  `show_audio_panel` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = tampilkan kartu pemutaran audio di layar TV/publik, 0 = sembunyikan',
  `bank_name` VARCHAR(100) NOT NULL DEFAULT '' COMMENT 'Nama bank untuk info rekening',
  `bank_account_number` VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'Nomor rekening masjid',
  `bank_account_name` VARCHAR(150) NOT NULL DEFAULT '' COMMENT 'Nama pemilik rekening',
  `bank_qris_path` VARCHAR(255) NULL DEFAULT NULL COMMENT 'URL path gambar QRIS masjid',
  `active_adzan_audio_id` INT UNSIGNED NULL COMMENT 'FK ke audio_files untuk adzan reguler',
  `active_adzan_subuh_audio_id` INT UNSIGNED NULL COMMENT 'FK ke audio_files untuk adzan Subuh',
  `admin_pin_hash` VARCHAR(255) NULL COMMENT 'Hash bcrypt PIN untuk membuka panel pengaturan dari layar TV',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mosques_code` (`code`),
  KEY `idx_mosques_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 2. Tabel `users` (Akun Login per Masjid)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mosque_id` INT UNSIGNED NOT NULL,
  `username` VARCHAR(80) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL DEFAULT '',
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('tv_display', 'admin', 'super_admin') NOT NULL DEFAULT 'tv_display',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_mosque_username` (`mosque_id`, `username`),
  KEY `idx_users_mosque_role` (`mosque_id`, `role`),
  CONSTRAINT `fk_users_mosque`
    FOREIGN KEY (`mosque_id`) REFERENCES `mosques` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 3. Tabel `prayer_schedules` (Cache / Penyimpanan Jadwal Shalat Harian per Masjid)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `prayer_schedules` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mosque_id` INT UNSIGNED NOT NULL,
  `schedule_date` DATE NOT NULL,
  `imsak` TIME NOT NULL,
  `subuh` TIME NOT NULL,
  `terbit` TIME NOT NULL,
  `dhuha` TIME NOT NULL,
  `dzuhur` TIME NOT NULL,
  `ashar` TIME NOT NULL,
  `maghrib` TIME NOT NULL,
  `isya` TIME NOT NULL,
  `is_manual_override` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 jika diedit manual agar tidak tertimpa sinkronisasi otomatis',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_prayer_mosque_date` (`mosque_id`, `schedule_date`),
  KEY `idx_prayer_date` (`schedule_date`),
  CONSTRAINT `fk_prayer_schedules_mosque`
    FOREIGN KEY (`mosque_id`) REFERENCES `mosques` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 4. Tabel `audio_files` (File Audio Adzan Subuh, Adzan Reguler, dan Murotal)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audio_files` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mosque_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `type` ENUM('adzan_subuh', 'adzan_regular', 'murotal', 'tarhim') NOT NULL,
  `file_path` VARCHAR(255) NOT NULL COMMENT 'URL path relatif, misal: /uploads/audio/xxx.mp3',
  `original_name` VARCHAR(255) NOT NULL DEFAULT '',
  `mime_type` VARCHAR(100) NOT NULL DEFAULT 'audio/mpeg',
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0,
  `duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audio_mosque_type` (`mosque_id`, `type`, `is_active`),
  CONSTRAINT `fk_audio_files_mosque`
    FOREIGN KEY (`mosque_id`) REFERENCES `mosques` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 5. Tabel `murotal_schedules` (Jadwal Pemutaran Murotal Otomatis per Jam & Hari)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `murotal_schedules` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mosque_id` INT UNSIGNED NOT NULL,
  `audio_file_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `play_time` TIME NOT NULL COMMENT 'Jam pemutaran HH:mm:ss dalam timezone masjid',
  `play_duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Batas durasi pemutaran (detik); 0 = putar penuh sesuai file audio',
  `days_of_week` VARCHAR(20) NOT NULL DEFAULT '0,1,2,3,4,5,6' COMMENT '0=Minggu,1=Senin,...,5=Jumat,6=Sabtu',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_murotal_mosque_enabled` (`mosque_id`, `is_enabled`, `play_time`),
  CONSTRAINT `fk_murotal_mosque`
    FOREIGN KEY (`mosque_id`) REFERENCES `mosques` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_murotal_audio`
    FOREIGN KEY (`audio_file_id`) REFERENCES `audio_files` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 5b. Tabel `pre_adzan_schedules` (Jadwal Tarhim / Audio Sebelum Waktu Adzan)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `pre_adzan_schedules` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mosque_id` INT UNSIGNED NOT NULL,
  `audio_file_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `prayer_key` ENUM('subuh', 'dzuhur', 'ashar', 'maghrib', 'isya') NOT NULL COMMENT 'Waktu shalat tujuan',
  `minutes_before` SMALLINT UNSIGNED NOT NULL DEFAULT 5 COMMENT 'Mulai diputar N menit sebelum adzan',
  `play_duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Batas durasi pemutaran (detik); 0 = putar penuh s/d adzan',
  `days_of_week` VARCHAR(20) NOT NULL DEFAULT '0,1,2,3,4,5,6' COMMENT '0=Minggu,1=Senin,...,5=Jumat,6=Sabtu',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_preadzan_mosque_enabled` (`mosque_id`, `is_enabled`, `prayer_key`),
  CONSTRAINT `fk_preadzan_mosque`
    FOREIGN KEY (`mosque_id`) REFERENCES `mosques` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_preadzan_audio`
    FOREIGN KEY (`audio_file_id`) REFERENCES `audio_files` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 6. Tabel `slide_photos` (Galeri Foto Slide TV Masjid)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `slide_photos` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mosque_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(150) NOT NULL DEFAULT '',
  `caption` VARCHAR(255) NOT NULL DEFAULT '',
  `image_path` VARCHAR(255) NOT NULL COMMENT 'URL path relatif, misal: /uploads/slides/xxx.jpg',
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_slides_mosque_order` (`mosque_id`, `is_active`, `sort_order`),
  CONSTRAINT `fk_slides_mosque`
    FOREIGN KEY (`mosque_id`) REFERENCES `mosques` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 7. Tabel `running_texts` (Teks Pengumuman Berjalan di Bagian Bawah Layar TV)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `running_texts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `mosque_id` INT UNSIGNED NOT NULL,
  `content` TEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_running_mosque_order` (`mosque_id`, `is_active`, `sort_order`),
  CONSTRAINT `fk_running_texts_mosque`
    FOREIGN KEY (`mosque_id`) REFERENCES `mosques` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Relasi FK dari `mosques` ke `audio_files` untuk Adzan Aktif
-- ------------------------------------------------------------------------------
ALTER TABLE `mosques`
  ADD CONSTRAINT `fk_mosques_active_adzan`
    FOREIGN KEY (`active_adzan_audio_id`) REFERENCES `audio_files` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_mosques_active_adzan_subuh`
    FOREIGN KEY (`active_adzan_subuh_audio_id`) REFERENCES `audio_files` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

SET FOREIGN_KEY_CHECKS = 1;
