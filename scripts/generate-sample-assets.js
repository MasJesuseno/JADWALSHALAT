/**
 * Generator aset sampel (Foto Slide SVG 1920x1080 & Audio WAV Sampel)
 * Memastikan tampilan TV dan fitur test audio langsung berfungsi di server staging
 * sebelum admin mengunggah foto asli masjid dan file MP3 adzan/murotal.
 */
const fs = require('fs');
const path = require('path');

const slidesDir = path.join(__dirname, '..', 'public', 'uploads', 'slides');
const audioDir = path.join(__dirname, '..', 'public', 'uploads', 'audio');

fs.mkdirSync(slidesDir, { recursive: true });
fs.mkdirSync(audioDir, { recursive: true });

fs.writeFileSync(path.join(slidesDir, '.gitkeep'), '');
fs.writeFileSync(path.join(audioDir, '.gitkeep'), '');

/**
 * Buat file WAV mono 16-bit PCM dari deretan nada harmonis
 */
function createMelodyWav(filePath, notes, sampleRate = 22050) {
  let totalSamples = 0;
  for (const n of notes) totalSamples += Math.floor(n.duration * sampleRate);

  const dataSize = totalSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20);  // PCM format
  buffer.writeUInt16LE(1, 22);  // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32);  // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (const note of notes) {
    const numSamples = Math.floor(note.duration * sampleRate);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const progress = i / numSamples;
      // Smooth attack & decay envelope
      const attack = Math.min(1, i / (sampleRate * 0.04));
      const release = Math.min(1, (numSamples - i) / (sampleRate * 0.15));
      const env = attack * release * Math.exp(-progress * 1.4);

      let sample = 0;
      if (note.freq > 0) {
        sample =
          0.65 * Math.sin(2 * Math.PI * note.freq * t) +
          0.25 * Math.sin(2 * Math.PI * note.freq * 2 * t) +
          0.10 * Math.sin(2 * Math.PI * note.freq * 3 * t);
      }
      const val = Math.max(-1, Math.min(1, sample * env * 0.55));
      buffer.writeInt16LE(Math.round(val * 32767), offset);
      offset += 2;
    }
  }

  fs.writeFileSync(filePath, buffer);
}

// 1. Sample Adzan Regular (6 detik - chime/melodi penanda adzan lembut)
createMelodyWav(path.join(audioDir, 'sample-adzan-regular.wav'), [
  { freq: 392.0, duration: 0.7 }, // G4
  { freq: 440.0, duration: 0.7 }, // A4
  { freq: 493.88, duration: 1.0 }, // B4
  { freq: 587.33, duration: 1.2 }, // D5
  { freq: 493.88, duration: 0.8 }, // B4
  { freq: 392.0, duration: 1.6 }  // G4
]);

// 2. Sample Adzan Subuh (6 detik - nada lembut menenangkan)
createMelodyWav(path.join(audioDir, 'sample-adzan-subuh.wav'), [
  { freq: 329.63, duration: 0.8 }, // E4
  { freq: 392.0, duration: 0.8 },  // G4
  { freq: 440.0, duration: 1.0 },  // A4
  { freq: 523.25, duration: 1.2 }, // C5
  { freq: 440.0, duration: 0.8 },  // A4
  { freq: 329.63, duration: 1.4 }  // E4
]);

// 3. Sample Murotal (8 detik - melodi arpeggio lembut sebagai placeholder sebelum upload MP3 murotal asli)
createMelodyWav(path.join(audioDir, 'sample-murotal.wav'), [
  { freq: 293.66, duration: 0.8 }, // D4
  { freq: 349.23, duration: 0.8 }, // F4
  { freq: 440.0, duration: 1.0 },  // A4
  { freq: 523.25, duration: 1.0 }, // C5
  { freq: 440.0, duration: 0.8 },  // A4
  { freq: 392.0, duration: 0.8 },  // G4
  { freq: 349.23, duration: 1.0 }, // F4
  { freq: 293.66, duration: 1.8 }  // D4
]);

// 4. Sample SVG Slides (16:9 elegan bernuansa Islami & Dompet Dhuafa)
const slides = [
  {
    filename: 'sample-slide-1.svg',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
  <defs>
    <linearGradient id="bg1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#052e2b"/>
      <stop offset="50%" stop-color="#0b4f46"/>
      <stop offset="100%" stop-color="#04221f"/>
    </linearGradient>
    <radialGradient id="glow1" cx="72%" cy="42%" r="48%">
      <stop offset="0%" stop-color="#eab308" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#eab308" stop-opacity="0"/>
    </radialGradient>
    <pattern id="geo1" width="120" height="120" patternUnits="userSpaceOnUse">
      <path d="M60 0 L120 60 L60 120 L0 60 Z" fill="none" stroke="#d4af37" stroke-opacity="0.09" stroke-width="1.5"/>
      <circle cx="60" cy="60" r="24" fill="none" stroke="#d4af37" stroke-opacity="0.08" stroke-width="1.2"/>
    </pattern>
  </defs>
  <rect width="1600" height="900" fill="url(#bg1)"/>
  <rect width="1600" height="900" fill="url(#geo1)"/>
  <rect width="1600" height="900" fill="url(#glow1)"/>
  <!-- Mosque silhouette -->
  <g transform="translate(880, 175)" opacity="0.24" fill="#facc15">
    <path d="M260 40 C260 40 160 140 160 245 L360 245 C360 140 260 40 260 40 Z"/>
    <rect x="85" y="245" width="350" height="230" rx="10"/>
    <rect x="45" y="130" width="34" height="345"/>
    <path d="M62 85 L42 135 L82 135 Z"/>
    <rect x="441" y="130" width="34" height="345"/>
    <path d="M458 85 L438 135 L478 135 Z"/>
    <path d="M260 315 C220 315 200 355 200 475 L320 475 C320 355 300 315 260 315 Z" fill="#052e2b"/>
  </g>
  <rect x="95" y="125" width="230" height="46" rx="23" fill="#eab308" fill-opacity="0.18" stroke="#facc15" stroke-opacity="0.5"/>
  <text x="210" y="155" text-anchor="middle" fill="#fde047" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="2">DOMPET DHUAFA</text>
  <text x="95" y="290" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="76" font-weight="800">Masjid Cordofa</text>
  <text x="95" y="365" fill="#a7f3d0" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="600">Pusat Ibadah, Dakwah &amp; Pemberdayaan Umat</text>
  <line x1="95" y1="420" x2="540" y2="420" stroke="#facc15" stroke-width="4" stroke-linecap="round"/>
  <text x="95" y="500" fill="#ecfdf5" font-family="Georgia, serif" font-size="34" font-style="italic">"Sesungguhnya shalat itu adalah kewajiban yang</text>
  <text x="95" y="550" fill="#ecfdf5" font-family="Georgia, serif" font-size="34" font-style="italic">ditentukan waktunya atas orang-orang yang beriman."</text>
  <text x="95" y="610" fill="#fde047" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="600">— QS. An-Nisa: 103</text>
</svg>`
  },
  {
    filename: 'sample-slide-2.svg',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
  <defs>
    <linearGradient id="bg2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#062c43"/>
      <stop offset="55%" stop-color="#0b4f6c"/>
      <stop offset="100%" stop-color="#042f2e"/>
    </linearGradient>
    <pattern id="geo2" width="100" height="100" patternUnits="userSpaceOnUse">
      <circle cx="50" cy="50" r="40" fill="none" stroke="#38bdf8" stroke-opacity="0.08" stroke-width="1.5"/>
      <path d="M50 10 L90 50 L50 90 L10 50 Z" fill="none" stroke="#facc15" stroke-opacity="0.07" stroke-width="1.2"/>
    </pattern>
  </defs>
  <rect width="1600" height="900" fill="url(#bg2)"/>
  <rect width="1600" height="900" fill="url(#geo2)"/>
  <rect x="95" y="120" width="320" height="46" rx="23" fill="#10b981" fill-opacity="0.22" stroke="#34d399" stroke-opacity="0.55"/>
  <text x="255" y="150" text-anchor="middle" fill="#6ee7b7" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="2">ZAKAT • INFAK • WAKAF</text>
  <text x="95" y="285" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="68" font-weight="800">Tunaikan ZISWAF Terbaik</text>
  <text x="95" y="365" fill="#fde047" font-family="Segoe UI, Arial, sans-serif" font-size="56" font-weight="700">Bersama Dompet Dhuafa</text>
  <text x="95" y="465" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="32">Bantu sesama melalui program Pendidikan, Kesehatan,</text>
  <text x="95" y="515" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="32">Ekonomi Produktif, Dakwah &amp; Tanggap Bencana.</text>
  <rect x="95" y="595" width="760" height="110" rx="18" fill="#ffffff" fill-opacity="0.08" stroke="#facc15" stroke-opacity="0.35"/>
  <text x="135" y="645" fill="#fde047" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700">INFO LAYANAN DONASI MASJID CORDOFA</text>
  <text x="135" y="685" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="600">dompetdhuafa.org  •  Unggah foto kegiatan asli di Panel Admin</text>
</svg>`
  },
  {
    filename: 'sample-slide-3.svg',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
  <defs>
    <linearGradient id="bg3" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e1b4b"/>
      <stop offset="50%" stop-color="#113a36"/>
      <stop offset="100%" stop-color="#052e2b"/>
    </linearGradient>
    <pattern id="geo3" width="90" height="90" patternUnits="userSpaceOnUse">
      <path d="M0 45 H90 M45 0 V90" stroke="#fde047" stroke-opacity="0.05" stroke-width="1"/>
      <rect x="22" y="22" width="46" height="46" transform="rotate(45 45 45)" fill="none" stroke="#fde047" stroke-opacity="0.09" stroke-width="1.2"/>
    </pattern>
  </defs>
  <rect width="1600" height="900" fill="url(#bg3)"/>
  <rect width="1600" height="900" fill="url(#geo3)"/>
  <rect x="95" y="125" width="290" height="46" rx="23" fill="#f59e0b" fill-opacity="0.2" stroke="#fbbf24" stroke-opacity="0.5"/>
  <text x="240" y="155" text-anchor="middle" fill="#fde68a" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="2">ADAB DI DALAM MASJID</text>
  <text x="95" y="290" fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" font-size="68" font-weight="800">Luruskan &amp; Rapatkan Shaf</text>
  <text x="95" y="370" fill="#a7f3d0" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="600">Matikan atau Senyapkan Ponsel Anda Sebelum Shalat</text>
  <g transform="translate(95, 455)">
    <rect x="0" y="0" width="430" height="175" rx="18" fill="#ffffff" fill-opacity="0.07" stroke="#34d399" stroke-opacity="0.35"/>
    <text x="32" y="55" fill="#6ee7b7" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">1. Menjaga Kekhusyukan</text>
    <text x="32" y="102" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="23">Hindari berbincang saat khutbah</text>
    <text x="32" y="138" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="23">dan selama pelaksanaan shalat.</text>

    <rect x="465" y="0" width="430" height="175" rx="18" fill="#ffffff" fill-opacity="0.07" stroke="#facc15" stroke-opacity="0.35"/>
    <text x="497" y="55" fill="#fde047" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">2. Menjaga Kebersihan</text>
    <text x="497" y="102" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="23">Rapikan sandal dan mukena pada</text>
    <text x="497" y="138" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="23">tempat yang telah disediakan.</text>

    <rect x="930" y="0" width="430" height="175" rx="18" fill="#ffffff" fill-opacity="0.07" stroke="#38bdf8" stroke-opacity="0.35"/>
    <text x="962" y="55" fill="#7dd3fc" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">3. Kajian Ba'da Dzuhur</text>
    <text x="962" y="102" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="23">Ikuti kajian rutin setiap Senin s/d</text>
    <text x="962" y="138" fill="#e2e8f0" font-family="Segoe UI, Arial, sans-serif" font-size="23">Kamis di Masjid Cordofa.</text>
  </g>
</svg>`
  }
];

for (const s of slides) {
  fs.writeFileSync(path.join(slidesDir, s.filename), s.svg, 'utf8');
}

console.log('Berhasil membuat aset sampel audio (3 WAV) & slide (3 SVG).');
