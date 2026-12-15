-- ==============================================================================
-- Seed Data Awal (Staging): Masjid Kordofa - Dompet Dhuafa & Contoh Multi-Masjid
-- ==============================================================================
-- Akun Login Default Staging:
--   1) Masjid Kordofa - Dompet Dhuafa:
--      - Admin / Super Admin : username = admin       | password = KordofaAdmin2026!
--      - Mode TV Display     : username = tv_kordofa  | password = KordofaTV2026!
--      - PIN Panel TV        : 123456
--   2) Masjid Al-Ikhlas Makassar - Dompet Dhuafa (contoh masjid di WITA):
--      - Admin               : username = admin       | password = MakassarAdmin2026!
--      - Mode TV Display     : username = tv_makassar | password = MakassarTV2026!
--      - PIN Panel TV        : 123456
-- ==============================================================================

SET NAMES utf8mb4;

-- 1. Seed Data Masjid
INSERT INTO `mosques` (
  `id`, `code`, `name`, `organization`, `address`, `city`,
  `latitude`, `longitude`, `timezone`, `calculation_method`, `madhab`, `hijri_offset`,
  `ihtiyath_json`, `iqomah_durations_json`,
  `adzan_duration_seconds`, `slide_interval_seconds`,
  `admin_pin_hash`, `is_active`
) VALUES
(
  1,
  'kordofa-dd',
  'Masjid Kordofa',
  'Dompet Dhuafa',
  'Philanthropy Building, Jl. Warung Jati Barat No. 14, Pasar Minggu, Jakarta Selatan',
  'Jakarta Selatan',
  -6.2789000,
  106.8294000,
  'Asia/Jakarta',
  'KEMENAG',
  'Shafi',
  0,
  JSON_OBJECT('imsak', 0, 'subuh', 2, 'terbit', -2, 'dhuha', 2, 'dzuhur', 2, 'ashar', 2, 'maghrib', 2, 'isya', 2),
  JSON_OBJECT('subuh', 12, 'dzuhur', 10, 'ashar', 10, 'maghrib', 7, 'isya', 10),
  180,
  10,
  '$2a$10$V5KStS8t6/.czSKrqCKZgO7Zk2hcanj1xdTNGVmvVqE5ijXmDiCVa',
  1
),
(
  2,
  'al-ikhlas-makassar-dd',
  'Masjid Al-Ikhlas Makassar',
  'Dompet Dhuafa Sulsel',
  'Jl. Abdullah Daeng Sirua, Makassar, Sulawesi Selatan',
  'Makassar',
  -5.1476650,
  119.4327320,
  'Asia/Makassar',
  'KEMENAG',
  'Shafi',
  0,
  JSON_OBJECT('imsak', 0, 'subuh', 2, 'terbit', -2, 'dhuha', 2, 'dzuhur', 2, 'ashar', 2, 'maghrib', 2, 'isya', 2),
  JSON_OBJECT('subuh', 12, 'dzuhur', 10, 'ashar', 10, 'maghrib', 7, 'isya', 10),
  180,
  12,
  '$2a$10$V5KStS8t6/.czSKrqCKZgO7Zk2hcanj1xdTNGVmvVqE5ijXmDiCVa',
  1
)
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`),
  `organization` = VALUES(`organization`);

-- 2. Seed Akun Login
INSERT INTO `users` (`id`, `mosque_id`, `username`, `full_name`, `password_hash`, `role`, `is_active`) VALUES
(1, 1, 'admin', 'Admin Masjid Kordofa', '$2a$10$S.lQepOW47Cvc.JYicYbAOYctbh9acYcMfPWn49Hq5oJfQC7efS6S', 'super_admin', 1),
(2, 1, 'tv_kordofa', 'Layar TV Masjid Kordofa', '$2a$10$X9aLi5Z8x343HNuO9E5a.ep9rL/OBWZ4skcZaLisKROG3VRUAouL.', 'tv_display', 1),
(3, 2, 'admin', 'Admin Masjid Al-Ikhlas Makassar', '$2a$10$bv5Vx7AqLa2zGVUAWWI.1OXHA6.FfpNvJktNX8jmLSZzFqAEgICGm', 'admin', 1),
(4, 2, 'tv_makassar', 'Layar TV Masjid Al-Ikhlas', '$2a$10$ZFgHBkM4TZUXg68L.i9M0uoqTz4OFfQKLrw5zVFwaFArAI3/k0KjS', 'tv_display', 1)
ON DUPLICATE KEY UPDATE
  `full_name` = VALUES(`full_name`);

-- 3. Seed Audio Sampel (dapat diganti/ditambah lewat Panel Pengaturan -> Upload MP3/WAV)
INSERT INTO `audio_files` (`id`, `mosque_id`, `title`, `type`, `file_path`, `original_name`, `mime_type`, `file_size`, `duration_seconds`, `is_active`) VALUES
(1, 1, 'Adzan Reguler Default (Sampel)', 'adzan_regular', '/uploads/audio/sample-adzan-regular.wav', 'sample-adzan-regular.wav', 'audio/wav', 264644, 6, 1),
(2, 1, 'Adzan Subuh Default (Sampel)', 'adzan_subuh', '/uploads/audio/sample-adzan-subuh.wav', 'sample-adzan-subuh.wav', 'audio/wav', 264644, 6, 1),
(3, 1, 'Murotal Al-Quran Pagi & Jumat (Sampel)', 'murotal', '/uploads/audio/sample-murotal.wav', 'sample-murotal.wav', 'audio/wav', 352844, 8, 1),
(4, 2, 'Adzan Reguler Default (Sampel)', 'adzan_regular', '/uploads/audio/sample-adzan-regular.wav', 'sample-adzan-regular.wav', 'audio/wav', 264644, 6, 1),
(5, 2, 'Adzan Subuh Default (Sampel)', 'adzan_subuh', '/uploads/audio/sample-adzan-subuh.wav', 'sample-adzan-subuh.wav', 'audio/wav', 264644, 6, 1),
(6, 2, 'Murotal Al-Quran (Sampel)', 'murotal', '/uploads/audio/sample-murotal.wav', 'sample-murotal.wav', 'audio/wav', 352844, 8, 1)
ON DUPLICATE KEY UPDATE
  `title` = VALUES(`title`);

-- Set audio adzan aktif untuk masing-masing masjid
UPDATE `mosques` SET `active_adzan_audio_id` = 1, `active_adzan_subuh_audio_id` = 2 WHERE `id` = 1;
UPDATE `mosques` SET `active_adzan_audio_id` = 4, `active_adzan_subuh_audio_id` = 5 WHERE `id` = 2;

-- 4. Seed Jadwal Murotal Otomatis
INSERT INTO `murotal_schedules` (`id`, `mosque_id`, `audio_file_id`, `title`, `play_time`, `days_of_week`, `is_enabled`) VALUES
(1, 1, 3, 'Murotal Menjelang Subuh', '04:00:00', '0,1,2,3,4,5,6', 1),
(2, 1, 3, 'Murotal Pagi Dhuha', '07:30:00', '1,2,3,4,5', 1),
(3, 1, 3, 'Murotal Surah Al-Kahfi (Jumat)', '11:15:00', '5', 1),
(4, 1, 3, 'Murotal Menjelang Maghrib', '17:30:00', '0,1,2,3,4,5,6', 1),
(5, 2, 6, 'Murotal Jumat Al-Ikhlas', '11:30:00', '5', 1)
ON DUPLICATE KEY UPDATE
  `title` = VALUES(`title`);

-- 5. Seed Foto Slide Galeri Masjid
INSERT INTO `slide_photos` (`id`, `mosque_id`, `title`, `caption`, `image_path`, `sort_order`, `is_active`) VALUES
(1, 1, 'Selamat Datang di Masjid Kordofa', 'Dompet Dhuafa • Mari Makmurkan Masjid dengan Shalat Berjamaah', '/uploads/slides/sample-slide-1.svg', 1, 1),
(2, 1, 'Program Zakat, Infak & Sedekah', 'Salurkan ZISWAF Anda melalui Dompet Dhuafa untuk Pemberdayaan Umat', '/uploads/slides/sample-slide-2.svg', 2, 1),
(3, 1, 'Kajian Rutin Ba''da Dzuhur', 'Hadirilah Kajian Islam Ilmiah setiap Senin–Kamis Ba''da Dzuhur di Masjid Kordofa', '/uploads/slides/sample-slide-3.svg', 3, 1),
(4, 2, 'Selamat Datang di Masjid Al-Ikhlas Makassar', 'Dompet Dhuafa Sulawesi Selatan • Luruskan & Rapatkan Shaf', '/uploads/slides/sample-slide-1.svg', 1, 1)
ON DUPLICATE KEY UPDATE
  `title` = VALUES(`title`);

-- 6. Seed Running Text Pengumuman
INSERT INTO `running_texts` (`id`, `mosque_id`, `content`, `sort_order`, `is_active`) VALUES
(1, 1, 'Selamat datang di Masjid Kordofa - Dompet Dhuafa. Mohon menonaktifkan atau mengheningkan nada dering ponsel selama berada di dalam masjid.', 1, 1),
(2, 1, 'Luruskan dan rapatkan shaf sebelum shalat berjamaah dimulai, karena lurus dan rapatnya shaf termasuk kesempurnaan shalat.', 2, 1),
(3, 1, 'Kajian Rutin Ba''da Dzuhur diselenggarakan setiap Senin hingga Kamis di ruang utama Masjid Kordofa. Terbuka untuk seluruh jamaah dan karyawan.', 3, 1),
(4, 1, 'Salurkan Zakat, Infak, Sedekah, dan Wakaf (ZISWAF) terbaik Anda melalui Dompet Dhuafa — Menebar Manfaat untuk Negeri.', 4, 1),
(5, 2, 'Selamat datang di Masjid Al-Ikhlas Makassar - Dompet Dhuafa Sulsel. Mari menjaga kebersihan dan kekhusyukan ibadah bersama.', 1, 1),
(6, 2, 'Mohon rapatkan shaf dan senyapkan telepon genggam sebelum shalat berjamaah dilaksanakan.', 2, 1)
ON DUPLICATE KEY UPDATE
  `content` = VALUES(`content`);
