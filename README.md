# Jadwal Shalat Digital TV Masjid (Multi-Masjid)

Aplikasi web **Jadwal Shalat Digital untuk Layar TV Masjid** berbasis **Node.js (Express)** dan **MySQL**, dirancang sebagai pengganti aplikasi lama (*Jasma*) untuk **Masjid Kordofa - Dompet Dhuafa** sekaligus mendukung arsitektur **multi-masjid** di berbagai kota dan zona waktu (`WIB`, `WITA`, `WIT`).

---

## Fitur Utama

1. **Multi-Masjid Terisolasi (`mosque_id`)**
   - Setiap masjid memiliki konfigurasi lokasi/koordinat, zona waktu, metode perhitungan, koreksi *ihtiyath*, durasi iqomah, foto slide, *running text*, file suara adzan, jadwal murotal, dan akun login yang sepenuhnya terpisah.
   - Dropdown pilihan masjid pada halaman **Login** diambil langsung dari MySQL.
2. **Tampilan TV Masjid Full-Screen (1920x1080 Landscape)**
   - Identitas masjid (*Masjid Kordofa - Dompet Dhuafa*), jam digital *real-time* beserta detik, tanggal Masehi & Hijriyah (dengan koreksi offset hari).
   - *Countdown* menuju waktu shalat berikutnya, sorotan kartu waktu shalat aktif/berikutnya (`Imsak`, `Subuh`, `Terbit`, `Dhuha`, `Dzuhur`, `Ashar`, `Maghrib`, `Isya`).
   - **Overlay Adzan** otomatis (memutar suara Adzan Subuh / Adzan Reguler sesuai waktu) dilanjutkan **Overlay Hitung Mundur Iqomah** dan pengingat merapatkan shaf.
   - **Galeri Foto Slide** otomatis dengan transisi halus setiap `slide_interval_seconds` detik.
   - **Running Text** pengumuman berjalan di bagian bawah layar.
   - **Penanganan Autoplay Browser Smart TV** lewat tombol **"Aktifkan Audio Adzan & Murotal"** serta sinkronisasi latar belakang otomatis tiap 60 detik.
3. **Audio Adzan & Jadwal Murotal Otomatis**
   - Ganti suara Adzan Subuh & Adzan Reguler aktif, unggah file MP3/WAV/OGG/M4A baru, dan tombol **Test Play** langsung di Panel Pengaturan.
   - Penjadwalan murotal berdasarkan jam (`HH:mm`) dan hari aktif (misalnya khusus Jumat `5`, Senin–Jumat `1,2,3,4,5`, atau setiap hari `0,1,2,3,4,5,6`).
4. **Panel Pengaturan CRUD & Keamanan**
   - Dilindungi autentikasi JWT (`bcryptjs` password hashing) serta proteksi **PIN Pengaturan** saat membuka panel dari layar TV.
   - CRUD lengkap: Profil & Lokasi Masjid, Sinkronisasi/Override Jadwal Shalat MySQL, Galeri Foto Slide, Running Text, Audio Adzan & Jadwal Murotal, Manajemen Akun, dan Pendaftaran Masjid Baru.

---

## Struktur Folder Proyek

```text
jadwal-shalat-tv-masjid/
├── database/
│   ├── schema.sql                  # Skema tabel MySQL relasional multi-masjid
│   └── seed.sql                    # Data awal Masjid Kordofa - Dompet Dhuafa & contoh WITA
├── deploy/
│   └── nginx-staging.conf          # Contoh konfigurasi Nginx reverse proxy staging
├── public/
│   ├── css/                        # Stylesheet (common, login, tv, admin)
│   ├── js/                         # Logika frontend (api, login, tv, admin)
│   ├── uploads/
│   │   ├── audio/                  # File upload audio adzan/murotal (+ 3 sampel WAV)
│   │   └── slides/                 # File upload foto slide (+ 3 sampel SVG)
│   ├── login.html                  # Halaman Login dengan pilihan masjid
│   ├── tv.html                     # Layar TV Full-Screen 1920x1080
│   └── admin.html                  # Panel Pengaturan CRUD per masjid
├── scripts/
│   ├── generate-sample-assets.js   # Generator aset sampel SVG & WAV
│   ├── init-db.js                  # Inisialisasi DB & import schema via Node.js
│   └── seed.js                     # Import seed data via Node.js
├── src/
│   ├── config/db.js                # Pool koneksi MySQL2
│   ├── middleware/
│   │   ├── auth.js                 # Verifikasi JWT & otorisasi Admin/PIN
│   │   └── upload.js               # Konfigurasi Multer untuk foto & audio
│   ├── routes/                     # REST API (auth, tv, mosque, schedules, slides, runningTexts, audio, murotal, users)
│   ├── services/
│   │   └── prayerCalculator.js     # Mesin hitung jadwal shalat (Adhan + Luxon) & cache MySQL
│   ├── app.js                      # Setup Express App
│   └── server.js                   # Entrypoint server HTTP
├── tests/
│   └── prayerCalculator.test.js    # Unit test perhitungan jadwal shalat & API
├── .env.example                    # Template variabel environment
├── ecosystem.config.js             # Konfigurasi PM2 Staging/Produksi
└── package.json
```

---

## Akun Login Default Staging (Seed Data)

Setelah meng-import `database/seed.sql`, akun berikut langsung tersedia untuk pengujian di Server Staging:

| Masjid | Zona Waktu | Username | Password | Role | PIN Panel TV |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Masjid Kordofa - Dompet Dhuafa** | `Asia/Jakarta` (WIB) | `admin` | `KordofaAdmin2026!` | `super_admin` | `123456` |
| **Masjid Kordofa - Dompet Dhuafa** | `Asia/Jakarta` (WIB) | `tv_kordofa` | `KordofaTV2026!` | `tv_display` | `123456` |
| **Masjid Al-Ikhlas Makassar - Dompet Dhuafa Sulsel** | `Asia/Makassar` (WITA) | `admin` | `MakassarAdmin2026!` | `admin` | `123456` |
| **Masjid Al-Ikhlas Makassar - Dompet Dhuafa Sulsel** | `Asia/Makassar` (WITA) | `tv_makassar` | `MakassarTV2026!` | `tv_display` | `123456` |

> **Penting:** Segera ganti password default dan PIN melalui menu **Panel Pengaturan** sebelum masuk ke tahap produksi.

---

## Panduan Deploy ke Server Staging

### Prasyarat Server Staging
- **Node.js** v18+ (disarankan v20 LTS atau v22/v24)
- **MySQL** 8.0+ (atau MySQL 5.7.8+ / MariaDB 10.4+)
- **PM2** (`npm install -g pm2`)
- **Nginx** (opsional, direkomendasikan untuk domain & HTTPS)

### Langkah 1 — Salin Proyek & Install Dependensi
```bash
# Masuk ke direktori aplikasi di server staging
cd /var/www/jadwal-shalat-tv-masjid

# Install dependensi produksi
npm install --omit=dev

# Pastikan aset sampel & folder upload tersedia
npm run assets:generate
```

### Langkah 2 — Konfigurasi Environment (`.env`)
```bash
cp .env.example .env
nano .env
```
Sesuaikan nilai berikut pada `.env`:
```env
NODE_ENV=staging
PORT=3000
HOST=0.0.0.0

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=jadwal_shalat_user
DB_PASSWORD=PasswordKuatMySQLStaging!
DB_NAME=jadwal_shalat_masjid

# Buat secret acak dengan perintah: openssl rand -hex 32
JWT_SECRET=isi_dengan_hasil_openssl_rand_hex_32
JWT_EXPIRES_IN=30d
```

### Langkah 3 — Buat Database & Import `schema.sql` + `seed.sql` ke MySQL

**Cara A — Menggunakan MySQL CLI (Disarankan di Server Staging Linux):**
```bash
# 1. Buat database dan user MySQL khusus aplikasi
mysql -u root -p <<'SQL'
CREATE DATABASE IF NOT EXISTS jadwal_shalat_masjid
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'jadwal_shalat_user'@'localhost'
  IDENTIFIED BY 'PasswordKuatMySQLStaging!';
GRANT ALL PRIVILEGES ON jadwal_shalat_masjid.* TO 'jadwal_shalat_user'@'localhost';
FLUSH PRIVILEGES;
SQL

# 2. Import skema tabel
mysql -u jadwal_shalat_user -p jadwal_shalat_masjid < database/schema.sql

# 3. Import data awal (Masjid Kordofa - Dompet Dhuafa + contoh multi-masjid)
mysql -u jadwal_shalat_user -p jadwal_shalat_masjid < database/seed.sql
```

**Cara B — Menggunakan Skrip Node.js Otomatis:**
```bash
node scripts/init-db.js --with-seed
```

### Langkah 4 — Jalankan Aplikasi dengan PM2
```bash
# Buat folder logs
mkdir -p logs

# Jalankan via PM2 menggunakan environment staging
pm2 start ecosystem.config.js --env staging

# Cek status & log
pm2 status
pm2 logs jadwal-shalat-tv-masjid --lines 50

# Simpan konfigurasi agar otomatis jalan saat server reboot
pm2 save
pm2 startup
```

### Langkah 5 — Verifikasi Kesehatan Server Staging
```bash
curl http://127.0.0.1:3000/api/health
```
Respon normal jika MySQL sudah terhubung:
```json
{
  "status": "ok",
  "app": "Jadwal Shalat Digital - TV Masjid",
  "env": "staging",
  "db": "connected",
  "timestamp": "..."
}
```

### Langkah 6 — Setup Nginx Reverse Proxy (Opsional)
Salin template [deploy/nginx-staging.conf](deploy/nginx-staging.conf) ke `/etc/nginx/sites-available/jadwal-shalat-staging`, sesuaikan `server_name` dan path `/uploads/`, lalu reload Nginx:
```bash
sudo cp deploy/nginx-staging.conf /etc/nginx/sites-available/jadwal-shalat-staging
sudo ln -s /etc/nginx/sites-available/jadwal-shalat-staging /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### Langkah 7 — Pengoperasian pada Smart TV / Mini PC Masjid
1. Buka browser (Chrome / Chromium Kiosk Mode) di perangkat TV masjid ke `http://<domain-staging>/login`.
2. Pilih **Masjid Kordofa — Dompet Dhuafa**, login menggunakan akun `tv_kordofa`, lalu pilih **Mode TV (Full-Screen)**.
3. Klik tombol **"🔊 Aktifkan Audio Adzan & Murotal"** satu kali agar browser mengizinkan pemutaran audio otomatis.
4. Klik **"⛶ Fullscreen"** (atau jalankan Chromium dengan flag `--kiosk --autoplay-policy=no-user-gesture-required` pada Mini PC/STB agar otomatis penuh dan audio langsung aktif saat TV menyala).

---

## Ringkasan REST API

| Method | Endpoint | Akses | Fungsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Publik | Cek status server & koneksi MySQL |
| `GET` | `/api/auth/mosques` | Publik | Daftar masjid aktif untuk dropdown Login |
| `POST` | `/api/auth/login` | Publik | Login dengan `mosque_id`, `username`, `password` |
| `GET` | `/api/auth/me` | Auth | Profil user & konfigurasi masjid aktif |
| `POST` | `/api/auth/verify-pin` | Auth | Verifikasi PIN/Password untuk membuka panel dari TV |
| `GET` | `/api/tv/bootstrap` | Auth | Data lengkap TV (jadwal, slide, running text, audio, murotal) |
| `GET/PUT` | `/api/mosque/settings` | Admin | Ambil & ubah lokasi, zona waktu, ihtiyath, iqomah, interval slide |
| `GET/POST` | `/api/mosque/all`, `/api/mosque/create` | Admin | Daftar seluruh masjid & tambah masjid baru |
| `GET/POST/PUT/DELETE` | `/api/schedules/*` | Admin | Jadwal bulanan, sinkronisasi ke MySQL, edit override manual |
| `GET/POST/PUT/DELETE` | `/api/slides/*` | Admin | Upload, ubah urutan, aktif/nonaktif, hapus foto slide |
| `GET/POST/PUT/DELETE` | `/api/running-texts/*` | Admin | CRUD pengumuman berjalan |
| `GET/POST/PUT/DELETE` | `/api/audio/*` | Admin | Upload audio MP3/WAV, pilih Adzan Subuh/Reguler aktif |
| `GET/POST/PUT/DELETE` | `/api/murotal/*` | Admin | CRUD jadwal murotal otomatis per jam & hari |
| `GET/POST/PUT/DELETE` | `/api/users/*` | Admin | Manajemen akun login (`tv_display` / `admin`) |
