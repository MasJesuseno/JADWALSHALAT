(function () {
  const tvRootEl = document.getElementById('tv-root');
  const IS_PUBLIC_MODE = tvRootEl?.dataset?.mode === 'public';
  const PUBLIC_MOSQUE_STORAGE_KEY = 'jsm_public_mosque_id';

  // Pastikan sudah login jika bukan mode publik
  if (!IS_PUBLIC_MODE && !JSM.getToken()) {
    window.location.href = '/login';
    return;
  }

  function getInitialPublicMosqueRef() {
    const params = new URLSearchParams(window.location.search);
    return (
      params.get('mosque') ||
      params.get('mosque_id') ||
      params.get('code') ||
      localStorage.getItem(PUBLIC_MOSQUE_STORAGE_KEY) ||
      ''
    );
  }

  let selectedPublicMosqueRef = IS_PUBLIC_MODE ? getInitialPublicMosqueRef() : '';

  const PRAYER_KEYS = ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'];
  const FARDHU_KEYS = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
  const PRAYER_LABELS = {
    imsak: 'Imsak',
    subuh: 'Subuh',
    terbit: 'Terbit',
    dhuha: 'Dhuha',
    dzuhur: 'Dzuhur',
    ashar: 'Ashar',
    maghrib: 'Maghrib',
    isya: 'Isya'
  };
  const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  // State aplikasi TV
  let state = {
    bootstrap: null,
    serverOffsetMs: 0,
    audioUnlocked: false,
    slidesSignature: '',
    currentSlideIndex: 0,
    slideTimerId: null,
    murotalStopTimerId: null,
    tickerSignature: '',
    lastDateIso: '',
    triggeredAdzanKeys: new Set(),
    triggeredMurotalKeys: new Set(),
    triggeredPreAdzanKeys: new Set(),
    overlay: {
      mode: null, // 'adzan' | 'iqomah' | 'shalat'
      prayerKey: null,
      endsAtMs: 0
    }
  };

  // DOM refs
  const elMosquePhoto = document.getElementById('mosque-photo-img');
  const elMosqueDefaultSvg = document.getElementById('mosque-default-svg');
  const elMosqueName = document.getElementById('mosque-name');
  const elMosqueOrg = document.getElementById('mosque-org-badge');
  const elMosqueLoc = document.getElementById('mosque-location');
  const elDateGregorian = document.getElementById('date-gregorian');
  const elDateHijri = document.getElementById('date-hijri');
  const elClockHm = document.getElementById('clock-hm');
  const elClockSec = document.getElementById('clock-sec');
  const elNextName = document.getElementById('next-prayer-name');
  const elNextTime = document.getElementById('next-prayer-time');
  const elCountdown = document.getElementById('countdown-timer');
  const elCurrentPill = document.getElementById('current-prayer-pill');
  const elSlideStage = document.getElementById('slide-stage');
  const elSlideCaptionBar = document.getElementById('slide-caption-bar');
  const elSlideTitle = document.getElementById('slide-title');
  const elSlideCaption = document.getElementById('slide-caption');
  const elSlideDots = document.getElementById('slide-dots');
  const elTickerTrack = document.getElementById('ticker-track');
  const elMurotalCard = document.getElementById('murotal-card');
  const elAudioBadge = document.getElementById('audio-status-badge');
  const btnEnableAudio = document.getElementById('btn-enable-audio');
  const elMurotalNowPlaying = document.getElementById('murotal-now-playing');
  const elMurotalNpTitle = document.getElementById('murotal-np-title');
  const elMurotalNextInfo = document.getElementById('murotal-next-info');
  const btnStopMurotal = document.getElementById('btn-stop-murotal');
  const elRekeningCard = document.getElementById('rekening-card');
  const elRekeningBank = document.getElementById('rekening-bank');
  const elRekeningNumber = document.getElementById('rekening-number');
  const elRekeningName = document.getElementById('rekening-account-name');
  const elRekeningQrisWrap = document.getElementById('rekening-qris-wrap');
  const elRekeningQrisImg = document.getElementById('rekening-qris-img');

  const adzanPlayer = document.getElementById('adzan-player');
  const murotalPlayer = document.getElementById('murotal-player');

  // Overlay DOM
  const elOverlay = document.getElementById('prayer-overlay');
  const elOverlayArabic = document.getElementById('overlay-arabic');
  const elOverlayBadge = document.getElementById('overlay-badge');
  const elOverlayTitle = document.getElementById('overlay-title');
  const elOverlayTimer = document.getElementById('overlay-timer');
  const elOverlaySubtitle = document.getElementById('overlay-subtitle');
  const elOverlayClock = document.getElementById('overlay-clock');
  const btnOverlaySkip = document.getElementById('btn-overlay-skip');

  // PIN Modal DOM (khusus mode TV terautentikasi)
  const elPinModal = document.getElementById('pin-modal');
  const elPinForm = document.getElementById('pin-form');
  const elPinInput = document.getElementById('pin-input');
  const elPinError = document.getElementById('pin-error');

  // Public Mosque Selector DOM (khusus mode publik)
  const elPublicMosqueSelect = document.getElementById('public-mosque-select');

  let webAudioCtx = null;

  function playBeep(freq = 880, durationSec = 0.16) {
    if (!state.audioUnlocked) return;
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCls) return;
      if (!webAudioCtx) webAudioCtx = new AudioContextCls();
      if (webAudioCtx.state === 'suspended') webAudioCtx.resume();
      const osc = webAudioCtx.createOscillator();
      const gain = webAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.18, webAudioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, webAudioCtx.currentTime + durationSec);
      osc.connect(gain);
      gain.connect(webAudioCtx.destination);
      osc.start();
      osc.stop(webAudioCtx.currentTime + durationSec);
    } catch {
      // Abaikan jika browser TV tidak mendukung WebAudio
    }
  }

  /**
   * Penanganan Autoplay Browser Smart TV:
   * Membuka kunci WebAudio & HTMLAudioElement melalui interaksi klik tombol "Aktifkan Audio".
   */
  async function unlockTvAudio() {
    try {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      if (AudioContextCls) {
        if (!webAudioCtx) webAudioCtx = new AudioContextCls();
        if (webAudioCtx.state === 'suspended') {
          await webAudioCtx.resume();
        }
      }

      // Prime audio elements dengan silent play attempt
      for (const el of [adzanPlayer, murotalPlayer]) {
        el.muted = false;
        el.volume = 1.0;
      }

      state.audioUnlocked = true;
      elAudioBadge.textContent = '🔊 Audio Aktif';
      elAudioBadge.classList.remove('locked');
      elAudioBadge.classList.add('unlocked');
      btnEnableAudio.classList.add('is-unlocked');
      playBeep(784, 0.12);
      JSM.showToast('Audio TV diaktifkan. Adzan & murotal akan diputar otomatis sesuai jadwal.', 'success');
    } catch (err) {
      JSM.showToast('Gagal mengaktifkan audio: ' + err.message, 'error');
    }
  }

  btnEnableAudio.addEventListener('click', unlockTvAudio);

  function stopMurotalPlayback() {
    if (state.murotalStopTimerId) {
      clearTimeout(state.murotalStopTimerId);
      state.murotalStopTimerId = null;
    }
    murotalPlayer.pause();
    murotalPlayer.currentTime = 0;
    elMurotalNowPlaying.hidden = true;
  }

  btnStopMurotal.addEventListener('click', stopMurotalPlayback);

  murotalPlayer.addEventListener('ended', stopMurotalPlayback);

  adzanPlayer.addEventListener('ended', () => {
    // Jika masih dalam mode overlay adzan, langsung lanjut ke iqomah
    if (state.overlay.mode === 'adzan' && state.overlay.prayerKey) {
      startIqomahOverlay(state.overlay.prayerKey);
    }
  });

  /**
   * Ambil waktu saat ini dalam timezone masjid yang aktif
   */
  function getMosqueNowParts(timezone) {
    const nowDate = new Date(Date.now() + state.serverOffsetMs);
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = {};
    for (const p of fmt.formatToParts(nowDate)) {
      parts[p.type] = p.value;
    }

    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const hour = parts.hour === '24' ? '00' : parts.hour;
    const minute = parts.minute;
    const second = parts.second;
    const secondsSinceMidnight = Number(hour) * 3600 + Number(minute) * 60 + Number(second);

    return {
      nowDate,
      isoDate: `${parts.year}-${parts.month}-${parts.day}`,
      hour,
      minute,
      second,
      hm: `${hour}:${minute}`,
      hms: `${hour}:${minute}:${second}`,
      dayOfWeek: weekdayMap[parts.weekday] ?? nowDate.getDay(),
      secondsSinceMidnight
    };
  }

  function timeStrToSeconds(timeStr) {
    if (!timeStr) return 0;
    const [h = 0, m = 0, s = 0] = String(timeStr).split(':').map(Number);
    return h * 3600 + m * 60 + s;
  }

  function formatDurationHMS(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  }

  function formatDurationMS(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ==================== SLIDESHOW ====================
  function renderSlides(slides, intervalSeconds) {
    const sig = JSON.stringify({ slides, intervalSeconds });
    if (sig === state.slidesSignature) return;
    state.slidesSignature = sig;

    if (state.slideTimerId) {
      clearInterval(state.slideTimerId);
      state.slideTimerId = null;
    }

    if (!slides || !slides.length) {
      elSlideStage.innerHTML =
        '<div class="slide-empty">Belum ada foto slide aktif. Unggah foto melalui Panel Pengaturan.</div>';
      elSlideCaptionBar.hidden = true;
      return;
    }

    elSlideStage.innerHTML = slides
      .map(
        (s, idx) => `
        <div class="slide-item ${idx === 0 ? 'active' : ''}" data-index="${idx}">
          <img src="${JSM.escapeHtml(s.image_path)}" alt="${JSM.escapeHtml(s.title || 'Slide Masjid')}" />
        </div>`
      )
      .join('');

    elSlideDots.innerHTML = slides
      .map((_, idx) => `<span class="slide-dot ${idx === 0 ? 'active' : ''}"></span>`)
      .join('');

    state.currentSlideIndex = 0;
    showSlideAt(0, slides);

    if (slides.length > 1) {
      const intervalMs = Math.max(3, Number(intervalSeconds) || 10) * 1000;
      state.slideTimerId = setInterval(() => {
        state.currentSlideIndex = (state.currentSlideIndex + 1) % slides.length;
        showSlideAt(state.currentSlideIndex, slides);
      }, intervalMs);
    }
  }

  function showSlideAt(index, slides) {
    const items = elSlideStage.querySelectorAll('.slide-item');
    const dots = elSlideDots.querySelectorAll('.slide-dot');
    items.forEach((el, i) => el.classList.toggle('active', i === index));
    dots.forEach((el, i) => el.classList.toggle('active', i === index));

    const current = slides[index];
    if (current && (current.title || current.caption)) {
      elSlideTitle.textContent = current.title || '';
      elSlideCaption.textContent = current.caption || '';
      elSlideCaptionBar.hidden = false;
    } else if (slides.length > 1) {
      elSlideTitle.textContent = '';
      elSlideCaption.textContent = '';
      elSlideCaptionBar.hidden = false;
    } else {
      elSlideCaptionBar.hidden = true;
    }
  }

  // ==================== RUNNING TEXT ====================
  function renderRunningTexts(texts) {
    const joined =
      texts && texts.length
        ? texts.map((t) => t.content).join('    ✦    ')
        : 'Selamat datang di Masjid. Mohon menonaktifkan nada dering ponsel dan merapatkan shaf sebelum shalat berjamaah.';

    if (joined === state.tickerSignature) return;
    state.tickerSignature = joined;

    elTickerTrack.textContent = joined;
    // Sesuaikan kecepatan animasi agar nyaman dibaca (sekitar 8-9 karakter/detik)
    const durationSec = Math.min(Math.max(Math.round(joined.length / 7.5), 22), 180);
    elTickerTrack.style.animation = 'none';
    void elTickerTrack.offsetWidth;
    elTickerTrack.style.animation = `tickerScroll ${durationSec}s linear infinite`;
  }

  // ==================== OVERLAY ADZAN & IQOMAH ====================
  function startAdzanOverlay(prayerKey) {
    const data = state.bootstrap;
    if (!data) return;

    // Hentikan murotal bila sedang berputar
    stopMurotalPlayback();

    const audioObj = prayerKey === 'subuh' ? data.audio?.adzanSubuh : data.audio?.adzanRegular;
    const configuredAudioDur = Number(audioObj?.duration_seconds || 0);
    const adzanDurationSec = configuredAudioDur >= 15
      ? configuredAudioDur
      : Math.max(15, Number(data.mosque.adzan_duration_seconds) || 180);
    state.overlay = {
      mode: 'adzan',
      prayerKey,
      endsAtMs: Date.now() + adzanDurationSec * 1000
    };

    elOverlayArabic.textContent = 'اللهُ أَكْبَرُ اللهُ أَكْبَرُ';
    elOverlayBadge.textContent = 'MEMASUKI WAKTU ADZAN';
    elOverlayTitle.textContent = PRAYER_LABELS[prayerKey]?.toUpperCase() || prayerKey.toUpperCase();
    elOverlayTimer.hidden = true;
    elOverlaySubtitle.textContent = `Telah masuk waktu shalat ${PRAYER_LABELS[prayerKey]} untuk wilayah ${data.mosque.city} dan sekitarnya.`;
    elOverlay.hidden = false;

    // Putar suara adzan Subuh atau Adzan Reguler
    if (audioObj && audioObj.file_path) {
      adzanPlayer.src = audioObj.file_path;
      adzanPlayer.currentTime = 0;
      adzanPlayer.play().catch((err) => {
        console.warn('Autoplay adzan diblokir browser TV:', err.message);
      });
    }
  }

  function startIqomahOverlay(prayerKey) {
    const data = state.bootstrap;
    if (!data) return;

    adzanPlayer.pause();
    adzanPlayer.currentTime = 0;

    const iqomahMinutes = Number(data.mosque.iqomah_durations_json?.[prayerKey] || 10);
    state.overlay = {
      mode: 'iqomah',
      prayerKey,
      endsAtMs: Date.now() + iqomahMinutes * 60 * 1000
    };

    elOverlayArabic.textContent = 'أَقِيمُوا الصَّفَّ';
    elOverlayBadge.textContent = `HITUNG MUNDUR IQOMAH — ${PRAYER_LABELS[prayerKey]?.toUpperCase() || ''}`;
    elOverlayTitle.textContent = 'MENJELANG IQOMAH';
    elOverlayTimer.hidden = false;
    elOverlaySubtitle.textContent =
      'Luruskan dan rapatkan shaf. Mohon menonaktifkan atau mengheningkan ponsel Anda.';
    elOverlay.hidden = false;
  }

  function startShalatNoticeOverlay(prayerKey) {
    state.overlay = {
      mode: 'shalat',
      prayerKey,
      endsAtMs: Date.now() + 90 * 1000 // Tampil 90 detik sebelum kembali ke layar normal
    };

    elOverlayArabic.textContent = 'سَوُّوا صُفُوفَكُمْ';
    elOverlayBadge.textContent = 'SHALAT BERJAMAAH DIMULAI';
    elOverlayTitle.textContent = `SHALAT ${PRAYER_LABELS[prayerKey]?.toUpperCase() || ''}`;
    elOverlayTimer.hidden = true;
    elOverlaySubtitle.textContent = 'Luruskan & rapatkan shaf karena lurus dan rapatnya shaf termasuk kesempurnaan shalat.';
    elOverlay.hidden = false;
    playBeep(660, 0.35);
  }

  function closeOverlay() {
    adzanPlayer.pause();
    adzanPlayer.currentTime = 0;
    state.overlay = { mode: null, prayerKey: null, endsAtMs: 0 };
    elOverlay.hidden = true;
  }

  btnOverlaySkip.addEventListener('click', () => {
    if (state.overlay.mode === 'adzan' && state.overlay.prayerKey) {
      startIqomahOverlay(state.overlay.prayerKey);
    } else {
      closeOverlay();
    }
  });

  // ==================== MUROTAL & TARHIM (PRA-ADZAN) SCHEDULER ====================
  function secondsToHm(totalSec) {
    const s = ((Math.floor(totalSec) % 86400) + 86400) % 86400;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function updateNextMurotalText(nowParts) {
    const murotalList = state.bootstrap?.murotalSchedules || [];
    const preAdzanList = state.bootstrap?.preAdzanSchedules || [];
    const today = state.bootstrap?.schedules?.today || {};

    if (!murotalList.length && !preAdzanList.length) {
      elMurotalNextInfo.textContent = 'Belum ada jadwal tarhim atau murotal aktif.';
      return;
    }

    const candidates = [];

    for (const m of murotalList) {
      const days = String(m.days_of_week || '').split(',').map((d) => d.trim());
      if (!days.includes(String(nowParts.dayOfWeek))) continue;
      const startSec = timeStrToSeconds(m.play_time);
      if (startSec > nowParts.secondsSinceMidnight) {
        candidates.push({
          startSec,
          html: `Berikutnya: <strong>${JSM.escapeHtml(m.title)}</strong> pukul <strong>${JSM.formatShortTime(m.play_time)}</strong>`
        });
      }
    }

    for (const pa of preAdzanList) {
      const days = String(pa.days_of_week || '').split(',').map((d) => d.trim());
      if (!days.includes(String(nowParts.dayOfWeek))) continue;
      const prayerSec = timeStrToSeconds(today[pa.prayer_key]);
      if (!prayerSec) continue;
      const startSec = prayerSec - Number(pa.minutes_before || 5) * 60;
      if (startSec > nowParts.secondsSinceMidnight) {
        const pLabel = PRAYER_LABELS[pa.prayer_key] || pa.prayer_key;
        candidates.push({
          startSec,
          html: `Tarhim berikutnya: <strong>${JSM.escapeHtml(pa.title)}</strong> pukul <strong>${secondsToHm(startSec)}</strong> (-${pa.minutes_before} mnt ${pLabel})`
        });
      }
    }

    if (candidates.length) {
      candidates.sort((a, b) => a.startSec - b.startSec);
      elMurotalNextInfo.innerHTML = candidates[0].html;
      return;
    }

    if (preAdzanList.length) {
      const pa = preAdzanList[0];
      const pLabel = PRAYER_LABELS[pa.prayer_key] || pa.prayer_key;
      elMurotalNextInfo.innerHTML = `Tarhim terjadwal: <strong>${JSM.escapeHtml(pa.title)}</strong> (-${pa.minutes_before} mnt sebelum ${pLabel})`;
      return;
    }

    const first = murotalList[0];
    const daysLabel = String(first.days_of_week)
      .split(',')
      .map((d) => DAY_SHORT[Number(d)] || '')
      .filter(Boolean)
      .join(', ');
    elMurotalNextInfo.innerHTML = `Murotal terjadwal: <strong>${JSM.escapeHtml(first.title)}</strong> (${JSM.formatShortTime(first.play_time)} • ${daysLabel})`;
  }

  function checkPreAdzanTrigger(nowParts) {
    if (state.overlay.mode) return;
    const list = state.bootstrap?.preAdzanSchedules || [];
    const today = state.bootstrap?.schedules?.today || {};
    if (!list.length) return;

    for (const sched of list) {
      const activeDays = String(sched.days_of_week || '').split(',').map((d) => d.trim());
      if (!activeDays.includes(String(nowParts.dayOfWeek))) continue;

      const prayerSec = timeStrToSeconds(today[sched.prayer_key]);
      if (!prayerSec) continue;

      const triggerSec = prayerSec - Number(sched.minutes_before || 5) * 60;
      const triggerKey = `${nowParts.isoDate}-pa-${sched.id}-${sched.prayer_key}`;

      if (
        nowParts.secondsSinceMidnight >= triggerSec &&
        nowParts.secondsSinceMidnight <= triggerSec + 5 &&
        !state.triggeredPreAdzanKeys.has(triggerKey)
      ) {
        state.triggeredPreAdzanKeys.add(triggerKey);
        stopMurotalPlayback();

        const pLabel = PRAYER_LABELS[sched.prayer_key] || sched.prayer_key;
        const limitSec = Number(sched.play_duration_seconds || 0);
        const durSuffix = limitSec > 0 ? ` (${formatDurationMS(limitSec)})` : '';
        elMurotalNpTitle.textContent = `${sched.title || sched.audio_title || 'Tarhim'} — Menjelang ${pLabel}${durSuffix}`;
        elMurotalNowPlaying.hidden = false;

        murotalPlayer.src = sched.file_path;
        murotalPlayer.currentTime = 0;
        murotalPlayer.play().then(() => {
          if (limitSec > 0) {
            state.murotalStopTimerId = setTimeout(stopMurotalPlayback, limitSec * 1000);
          }
        }).catch((err) => {
          console.warn('Autoplay tarhim diblokir browser TV:', err.message);
          stopMurotalPlayback();
        });
        break;
      }
    }
  }

  function checkMurotalTrigger(nowParts) {
    if (state.overlay.mode) return; // Jangan ganggu saat Adzan / Iqomah
    const list = state.bootstrap?.murotalSchedules || [];
    if (!list.length) return;

    for (const sched of list) {
      const activeDays = String(sched.days_of_week || '')
        .split(',')
        .map((d) => d.trim());
      if (!activeDays.includes(String(nowParts.dayOfWeek))) continue;

      const schedHm = JSM.formatShortTime(sched.play_time);
      const triggerKey = `${nowParts.isoDate}-${sched.id}-${schedHm}`;

      if (nowParts.hm === schedHm && Number(nowParts.second) <= 5 && !state.triggeredMurotalKeys.has(triggerKey)) {
        state.triggeredMurotalKeys.add(triggerKey);
        stopMurotalPlayback();
        const limitSec = Number(sched.play_duration_seconds || 0);
        const durSuffix = limitSec > 0 ? ` (${formatDurationMS(limitSec)})` : '';
        elMurotalNpTitle.textContent = (sched.title || sched.audio_title || 'Murotal Al-Quran') + durSuffix;
        elMurotalNowPlaying.hidden = false;

        murotalPlayer.src = sched.file_path;
        murotalPlayer.currentTime = 0;
        murotalPlayer.play().then(() => {
          if (limitSec > 0) {
            state.murotalStopTimerId = setTimeout(stopMurotalPlayback, limitSec * 1000);
          }
        }).catch((err) => {
          console.warn('Autoplay murotal diblokir browser TV:', err.message);
          stopMurotalPlayback();
        });
        break;
      }
    }
  }

  // ==================== BOOTSTRAP & TICK LOOP ====================
  function applyBootstrap(data) {
    state.bootstrap = data;
    state.serverOffsetMs = (data.serverEpochMs || Date.now()) - Date.now();
    state.lastDateIso = data.dateInfo?.isoDate || '';

    const m = data.mosque;
    document.title = `${m.name}${m.organization ? ' - ' + m.organization : ''} | TV Masjid`;
    elMosqueName.textContent = m.name;
    if (m.photo_path) {
      elMosquePhoto.src = m.photo_path;
      elMosquePhoto.hidden = false;
      elMosqueDefaultSvg.style.display = 'none';
      JSM.setFavicon(m.photo_path);
    } else {
      elMosquePhoto.removeAttribute('src');
      elMosquePhoto.hidden = true;
      elMosqueDefaultSvg.style.display = '';
      JSM.setFavicon(null);
    }
    if (m.organization) {
      elMosqueOrg.textContent = m.organization;
      elMosqueOrg.hidden = false;
    } else {
      elMosqueOrg.hidden = true;
    }
    elMosqueLoc.textContent = [m.city, m.timezone].filter(Boolean).join(' • ');

    // Tampilkan / sembunyikan kartu pemutaran audio sesuai pengaturan masjid
    if (elMurotalCard) {
      const showAudioPanel = m.show_audio_panel !== 0 && m.show_audio_panel !== false;
      elMurotalCard.hidden = !showAudioPanel;
    }

    // Tampilkan info rekening masjid bila nomor rekening atau gambar QRIS sudah diisi
    if (elRekeningCard) {
      const bankNumber = String(m.bank_account_number || '').trim();
      const qrisPath = String(m.bank_qris_path || '').trim();
      if (bankNumber || qrisPath) {
        elRekeningBank.textContent = String(m.bank_name || '').trim();
        elRekeningBank.hidden = !elRekeningBank.textContent;
        elRekeningNumber.textContent = bankNumber || '—';
        elRekeningNumber.hidden = !bankNumber;
        elRekeningName.textContent = String(m.bank_account_name || '').trim() || '-';
        elRekeningName.parentElement.hidden = !bankNumber;
        if (elRekeningQrisWrap && elRekeningQrisImg) {
          if (qrisPath) {
            elRekeningQrisImg.src = qrisPath;
            elRekeningQrisWrap.hidden = false;
          } else {
            elRekeningQrisImg.removeAttribute('src');
            elRekeningQrisWrap.hidden = true;
          }
        }
        elRekeningCard.hidden = false;
      } else {
        elRekeningCard.hidden = true;
      }
    }

    elDateGregorian.textContent = data.dateInfo?.gregorian || '';
    elDateHijri.textContent = data.dateInfo?.hijri || '';

    // Isi 8 waktu shalat hari ini
    const today = data.schedules?.today || {};
    for (const key of PRAYER_KEYS) {
      const el = document.getElementById(`time-${key}`);
      if (el) el.textContent = JSM.formatShortTime(today[key]);
    }

    renderSlides(data.slides || [], m.slide_interval_seconds);
    renderRunningTexts(data.runningTexts || []);

    // Sinkronkan dropdown pilihan masjid di mode publik
    if (IS_PUBLIC_MODE && elPublicMosqueSelect && Array.isArray(data.mosques)) {
      const prevSig = elPublicMosqueSelect.dataset.sig || '';
      const nextSig = JSON.stringify(data.mosques.map((x) => [x.id, x.name, x.organization, x.city]));
      if (prevSig !== nextSig) {
        elPublicMosqueSelect.dataset.sig = nextSig;
        elPublicMosqueSelect.innerHTML = data.mosques
          .map((item) => `<option value="${item.id}">${JSM.escapeHtml(item.name)}</option>`)
          .join('');
      }
      elPublicMosqueSelect.value = String(m.id);
      selectedPublicMosqueRef = String(m.id);
      localStorage.setItem(PUBLIC_MOSQUE_STORAGE_KEY, String(m.id));
    }
  }

  async function fetchBootstrap() {
    try {
      const url = IS_PUBLIC_MODE
        ? selectedPublicMosqueRef
          ? `/api/tv/public/${encodeURIComponent(selectedPublicMosqueRef)}`
          : '/api/tv/public'
        : '/api/tv/bootstrap';
      const data = await JSM.apiFetch(url, { skipAuthRedirect: IS_PUBLIC_MODE });
      applyBootstrap(data);
    } catch (err) {
      console.error('Gagal sinkronisasi data TV:', err);
    }
  }

  function tickEverySecond() {
    const data = state.bootstrap;
    if (!data) return;

    const tz = data.mosque?.timezone || 'Asia/Jakarta';
    const nowParts = getMosqueNowParts(tz);

    // Update Jam Real-Time
    elClockHm.textContent = nowParts.hm;
    elClockSec.textContent = nowParts.second;
    elOverlayClock.textContent = nowParts.hms;

    // Deteksi pergantian hari (midnight rollover) -> muat ulang jadwal baru
    if (state.lastDateIso && nowParts.isoDate !== state.lastDateIso) {
      state.lastDateIso = nowParts.isoDate;
      state.triggeredAdzanKeys.clear();
      state.triggeredMurotalKeys.clear();
      state.triggeredPreAdzanKeys.clear();
      fetchBootstrap();
      return;
    }

    const today = data.schedules?.today || {};
    const tomorrow = data.schedules?.tomorrow || {};

    // Hitung waktu shalat aktif & waktu shalat berikutnya
    let nextKey = null;
    let nextTargetSec = 0;
    let nextDisplayTime = '';
    let currentKey = 'isya';

    for (const key of PRAYER_KEYS) {
      const sec = timeStrToSeconds(today[key]);
      if (nowParts.secondsSinceMidnight >= sec) {
        currentKey = key;
      } else if (!nextKey) {
        nextKey = key;
        nextTargetSec = sec;
        nextDisplayTime = JSM.formatShortTime(today[key]);
      }
    }

    let remainingSec = 0;
    if (nextKey) {
      remainingSec = nextTargetSec - nowParts.secondsSinceMidnight;
    } else {
      // Sudah melewati Isya -> hitung menuju Subuh besok (atau Imsak besok)
      nextKey = 'subuh';
      nextDisplayTime = JSM.formatShortTime(tomorrow.subuh || today.subuh);
      const tomorrowSubuhSec = timeStrToSeconds(tomorrow.subuh || today.subuh);
      remainingSec = 86400 - nowParts.secondsSinceMidnight + tomorrowSubuhSec;
    }

    elNextName.textContent = PRAYER_LABELS[nextKey] || nextKey;
    elNextTime.textContent = `Pukul ${nextDisplayTime}`;
    elCountdown.textContent = formatDurationHMS(remainingSec);
    elCurrentPill.textContent = `Waktu saat ini: ${PRAYER_LABELS[currentKey] || currentKey}`;

    // Highlight kartu jadwal shalat
    document.querySelectorAll('.prayer-card').forEach((card) => {
      const key = card.dataset.prayer;
      const pSec = timeStrToSeconds(today[key]);
      card.classList.toggle('is-next', key === nextKey);
      card.classList.toggle('is-current', key === currentKey && key !== nextKey);
      card.classList.toggle('is-passed', pSec < nowParts.secondsSinceMidnight && key !== currentKey);
    });

    // Cek trigger Adzan otomatis (untuk 5 waktu shalat fardhu)
    for (const fKey of FARDHU_KEYS) {
      const fHm = JSM.formatShortTime(today[fKey]);
      const triggerKey = `${nowParts.isoDate}-${fKey}`;
      if (nowParts.hm === fHm && Number(nowParts.second) <= 3 && !state.triggeredAdzanKeys.has(triggerKey)) {
        state.triggeredAdzanKeys.add(triggerKey);
        startAdzanOverlay(fKey);
        break;
      }
    }

    // Update Overlay Adzan / Iqomah / Shalat
    if (state.overlay.mode) {
      const leftMs = state.overlay.endsAtMs - Date.now();
      const leftSec = Math.ceil(leftMs / 1000);

      if (state.overlay.mode === 'adzan') {
        if (leftMs <= 0) {
          startIqomahOverlay(state.overlay.prayerKey);
        }
      } else if (state.overlay.mode === 'iqomah') {
        elOverlayTimer.textContent = formatDurationMS(leftSec);
        if (leftSec > 0 && leftSec <= 5) {
          playBeep(980, 0.14);
        }
        if (leftMs <= 0) {
          startShalatNoticeOverlay(state.overlay.prayerKey);
        }
      } else if (state.overlay.mode === 'shalat') {
        if (leftMs <= 0) {
          closeOverlay();
        }
      }
    }

    // Cek jadwal tarhim (pra-adzan) & murotal otomatis + update label jadwal berikutnya
    updateNextMurotalText(nowParts);
    checkPreAdzanTrigger(nowParts);
    checkMurotalTrigger(nowParts);
  }

  // ==================== KONTROL TV & PIN PENGATURAN ====================
  document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  if (IS_PUBLIC_MODE && elPublicMosqueSelect) {
    elPublicMosqueSelect.addEventListener('change', async () => {
      const newId = elPublicMosqueSelect.value;
      if (!newId) return;
      selectedPublicMosqueRef = newId;
      localStorage.setItem(PUBLIC_MOSQUE_STORAGE_KEY, newId);
      try {
        const nextUrl = `${window.location.pathname}?mosque=${encodeURIComponent(newId)}`;
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // Abaikan jika browser TV tidak mendukung history API
      }
      stopMurotalPlayback();
      closeOverlay();
      state.slidesSignature = '';
      state.tickerSignature = '';
      state.triggeredAdzanKeys.clear();
      state.triggeredMurotalKeys.clear();
      state.triggeredPreAdzanKeys.clear();
      await fetchBootstrap();
      tickEverySecond();
    });
  }

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    if (confirm('Keluar dari tampilan TV masjid ini untuk mengganti masjid atau akun?')) {
      JSM.logout();
    }
  });

  function openSettingsGuard() {
    if (IS_PUBLIC_MODE) {
      window.location.href = '/login';
      return;
    }
    const user = JSM.getUser();
    if (user && (user.role === 'admin' || user.role === 'super_admin')) {
      window.location.href = '/admin';
      return;
    }
    elPinInput.value = '';
    elPinError.hidden = true;
    elPinModal.hidden = false;
    setTimeout(() => elPinInput.focus(), 50);
  }

  document.getElementById('btn-open-settings')?.addEventListener('click', openSettingsGuard);

  document.getElementById('btn-pin-cancel')?.addEventListener('click', () => {
    if (elPinModal) elPinModal.hidden = true;
  });

  elPinForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    elPinError.hidden = true;
    try {
      const data = await JSM.apiFetch('/api/auth/verify-pin', {
        method: 'POST',
        body: { pin: elPinInput.value },
        skipAuthRedirect: true
      });
      if (data.token) {
        JSM.updateToken(data.token);
      }
      window.location.href = '/admin';
    } catch (err) {
      elPinError.textContent = err.message || 'PIN salah.';
      elPinError.hidden = false;
    }
  });

  // Pintasan keyboard untuk operator TV (Ctrl+Shift+S = Pengaturan, F = Fullscreen)
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      openSettingsGuard();
    }
  });

  // Mulai inisialisasi & interval polling 60 detik
  fetchBootstrap().then(() => {
    tickEverySecond();
    setInterval(tickEverySecond, 1000);
    setInterval(fetchBootstrap, 60 * 1000);
  });
})();
