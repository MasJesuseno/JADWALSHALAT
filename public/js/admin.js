(function () {
  if (!JSM.getToken()) {
    window.location.href = '/login';
    return;
  }

  const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const MONTH_LABELS = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const CITY_PRESETS = {
    cordofa: { city: 'Jakarta Selatan', lat: -6.2789, lng: 106.8294, tz: 'Asia/Jakarta' },
    makassar: { city: 'Makassar', lat: -5.147665, lng: 119.432732, tz: 'Asia/Makassar' },
    jayapura: { city: 'Jayapura', lat: -2.5916025, lng: 140.6689995, tz: 'Asia/Jayapura' },
    surabaya: { city: 'Surabaya', lat: -7.2574719, lng: 112.7520883, tz: 'Asia/Jakarta' }
  };

  const TAB_TITLES = {
    'tab-settings': ['Profil, Lokasi & Jadwal Shalat', 'Atur koordinat, zona waktu, metode perhitungan, koreksi ihtiyath, iqomah & sinkronisasi MySQL.'],
    'tab-slides': ['Galeri Foto Slide Masjid', 'Unggah, urutkan, dan aktifkan foto kegiatan yang tampil di layar TV masjid ini.'],
    'tab-running': ['Running Text Pengumuman', 'Kelola teks pengumuman berjalan khusus untuk layar TV masjid ini.'],
    'tab-audio': ['Suara Adzan, Tarhim & Murotal', 'Ganti suara adzan Subuh/reguler, unggah file audio, atur jadwal Tarhim sebelum adzan, dan jadwal murotal otomatis.'],
    'tab-multi': ['Multi-Masjid & Akun Pengguna', 'Kelola akun login masjid aktif dan daftarkan masjid baru di lokasi/zona waktu lain.']
  };

  let cachedSlides = [];
  let cachedAudio = [];
  let cachedRunning = [];
  let cachedMurotal = [];
  let cachedPreAdzan = [];
  let cachedMonthDays = [];

  const PRAYER_LABELS_MAP = {
    subuh: 'Subuh',
    dzuhur: 'Dzuhur',
    ashar: 'Ashar',
    maghrib: 'Maghrib',
    isya: 'Isya'
  };

  const audioPreview = document.getElementById('admin-audio-preview');

  // ==================== TAB NAVIGATION ====================
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === target));
      const [title, sub] = TAB_TITLES[target] || ['Pengaturan', ''];
      document.getElementById('page-title').textContent = title;
      document.getElementById('page-subtitle').textContent = sub;

      if (target === 'tab-slides') loadSlides();
      if (target === 'tab-running') loadRunningTexts();
      if (target === 'tab-audio') loadAudioAndMurotal();
      if (target === 'tab-multi') loadUsersAndMosques();
    });
  });

  document.getElementById('btn-admin-logout').addEventListener('click', () => {
    JSM.logout();
  });

  // ==================== TAB 1: PROFIL & JADWAL SHALAT ====================
  function renderMosquePhotoUI(photoPath) {
    const previewImg = document.getElementById('mosque-photo-preview');
    const placeholder = document.getElementById('mosque-photo-placeholder');
    const deleteBtn = document.getElementById('btn-delete-mosque-photo');
    const sidebarImg = document.getElementById('sidebar-mosque-photo');

    if (photoPath) {
      const bustUrl = `${photoPath}${photoPath.includes('?') ? '&' : '?'}t=${Date.now()}`;
      previewImg.src = bustUrl;
      previewImg.hidden = false;
      placeholder.hidden = true;
      deleteBtn.hidden = false;
      sidebarImg.src = bustUrl;
      sidebarImg.hidden = false;
      JSM.setFavicon(bustUrl);
    } else {
      previewImg.removeAttribute('src');
      previewImg.hidden = true;
      placeholder.hidden = false;
      deleteBtn.hidden = true;
      sidebarImg.removeAttribute('src');
      sidebarImg.hidden = true;
      JSM.setFavicon(null);
    }
  }

  document.getElementById('mosque-photo-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const previewImg = document.getElementById('mosque-photo-preview');
    const placeholder = document.getElementById('mosque-photo-placeholder');
    previewImg.src = objectUrl;
    previewImg.hidden = false;
    placeholder.hidden = true;
  });

  document.getElementById('mosque-photo-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('mosque-photo-file');
    if (!fileInput.files?.length) {
      JSM.showToast('Pilih file foto masjid terlebih dahulu.', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('photo', fileInput.files[0]);

    try {
      const res = await JSM.apiFetch('/api/mosque/photo', { method: 'POST', body: fd });
      renderMosquePhotoUI(res.photo_path);
      fileInput.value = '';
      JSM.showToast(res.message, 'success');
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-delete-mosque-photo').addEventListener('click', async () => {
    if (!confirm('Hapus foto masjid dan kembalikan ke ikon default?')) return;
    try {
      const res = await JSM.apiFetch('/api/mosque/photo', { method: 'DELETE' });
      renderMosquePhotoUI(null);
      document.getElementById('mosque-photo-file').value = '';
      JSM.showToast(res.message, 'success');
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  function renderQrisUI(qrisPath) {
    const previewImg = document.getElementById('qris-preview');
    const placeholder = document.getElementById('qris-placeholder');
    const deleteBtn = document.getElementById('btn-delete-qris');

    if (qrisPath) {
      const bustUrl = `${qrisPath}${qrisPath.includes('?') ? '&' : '?'}t=${Date.now()}`;
      previewImg.src = bustUrl;
      previewImg.hidden = false;
      placeholder.hidden = true;
      deleteBtn.hidden = false;
    } else {
      previewImg.removeAttribute('src');
      previewImg.hidden = true;
      placeholder.hidden = false;
      deleteBtn.hidden = true;
    }
  }

  document.getElementById('qris-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewImg = document.getElementById('qris-preview');
    const placeholder = document.getElementById('qris-placeholder');
    previewImg.src = URL.createObjectURL(file);
    previewImg.hidden = false;
    placeholder.hidden = true;
  });

  document.getElementById('btn-upload-qris').addEventListener('click', async () => {
    const fileInput = document.getElementById('qris-file');
    if (!fileInput.files?.length) {
      JSM.showToast('Pilih file gambar QRIS terlebih dahulu.', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('qris', fileInput.files[0]);

    try {
      const res = await JSM.apiFetch('/api/mosque/qris', { method: 'POST', body: fd });
      renderQrisUI(res.bank_qris_path);
      fileInput.value = '';
      JSM.showToast(res.message, 'success');
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-delete-qris').addEventListener('click', async () => {
    if (!confirm('Hapus gambar QRIS dari layar TV?')) return;
    try {
      const res = await JSM.apiFetch('/api/mosque/qris', { method: 'DELETE' });
      renderQrisUI(null);
      document.getElementById('qris-file').value = '';
      JSM.showToast(res.message, 'success');
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  async function loadSettings() {
    try {
      const [meData, settingsData] = await Promise.all([
        JSM.apiFetch('/api/auth/me'),
        JSM.apiFetch('/api/mosque/settings')
      ]);

      const m = settingsData.mosque;
      const u = meData.user;
      document.getElementById('sidebar-mosque-name').textContent =
        m.organization ? `${m.name} — ${m.organization}` : m.name;
      document.getElementById('sidebar-user-badge').textContent = `Login: ${u.username} (${u.role})`;
      renderMosquePhotoUI(m.photo_path || null);
      renderQrisUI(m.bank_qris_path || null);

      // Populate select options
      const tzSelect = document.getElementById('s-tz');
      tzSelect.innerHTML = settingsData.meta.timezones
        .map((t) => `<option value="${t.id}">${JSM.escapeHtml(t.label)}</option>`)
        .join('');
      if (!settingsData.meta.timezones.some((t) => t.id === m.timezone)) {
        tzSelect.innerHTML += `<option value="${JSM.escapeHtml(m.timezone)}">${JSM.escapeHtml(m.timezone)}</option>`;
      }

      const methodSelect = document.getElementById('s-method');
      methodSelect.innerHTML = settingsData.meta.methods
        .map((mt) => `<option value="${mt.id}">${JSM.escapeHtml(mt.label)}</option>`)
        .join('');

      // Fill values
      document.getElementById('s-name').value = m.name || '';
      document.getElementById('s-org').value = m.organization || '';
      document.getElementById('s-city').value = m.city || '';
      document.getElementById('s-address').value = m.address || '';
      document.getElementById('s-lat').value = m.latitude;
      document.getElementById('s-lng').value = m.longitude;
      tzSelect.value = m.timezone || 'Asia/Jakarta';
      methodSelect.value = m.calculation_method || 'KEMENAG';
      document.getElementById('s-madhab').value = m.madhab || 'Shafi';
      document.getElementById('s-hijri-offset').value = String(m.hijri_offset ?? 0);
      document.getElementById('s-slide-interval').value = m.slide_interval_seconds || 10;
      document.getElementById('s-adzan-dur').value = m.adzan_duration_seconds || 180;
      document.getElementById('s-show-audio-panel').value = String(m.show_audio_panel === 0 ? 0 : 1);
      document.getElementById('s-bank-name').value = m.bank_name || '';
      document.getElementById('s-bank-number').value = m.bank_account_number || '';
      document.getElementById('s-bank-account-name').value = m.bank_account_name || '';

      const ih = m.ihtiyath_json || {};
      ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'].forEach((k) => {
        document.getElementById(`ih-${k}`).value = ih[k] ?? 0;
      });

      const iq = m.iqomah_durations_json || {};
      ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].forEach((k) => {
        document.getElementById(`iq-${k}`).value = iq[k] ?? 10;
      });
    } catch (err) {
      if (err.status === 403) {
        JSM.showToast('Sesi ini tidak memiliki izin Admin. Silakan masuk via PIN di layar TV atau login akun Admin.', 'error');
        setTimeout(() => { window.location.href = '/tv'; }, 1800);
        return;
      }
      JSM.showToast(err.message, 'error');
    }
  }

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = CITY_PRESETS[btn.dataset.preset];
      if (!p) return;
      document.getElementById('s-city').value = p.city;
      document.getElementById('s-lat').value = p.lat;
      document.getElementById('s-lng').value = p.lng;
      document.getElementById('s-tz').value = p.tz;
      JSM.showToast(`Koordinat diisi ke preset ${p.city} (${p.tz}). Klik Simpan untuk menerapkan.`, 'info');
    });
  });

  document.getElementById('mosque-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: document.getElementById('s-name').value.trim(),
        organization: document.getElementById('s-org').value.trim(),
        city: document.getElementById('s-city').value.trim(),
        address: document.getElementById('s-address').value.trim(),
        latitude: Number(document.getElementById('s-lat').value),
        longitude: Number(document.getElementById('s-lng').value),
        timezone: document.getElementById('s-tz').value,
        calculation_method: document.getElementById('s-method').value,
        madhab: document.getElementById('s-madhab').value,
        hijri_offset: Number(document.getElementById('s-hijri-offset').value),
        slide_interval_seconds: Number(document.getElementById('s-slide-interval').value),
        adzan_duration_seconds: Number(document.getElementById('s-adzan-dur').value),
        show_audio_panel: Number(document.getElementById('s-show-audio-panel').value),
        bank_name: document.getElementById('s-bank-name').value.trim(),
        bank_account_number: document.getElementById('s-bank-number').value.trim(),
        bank_account_name: document.getElementById('s-bank-account-name').value.trim(),
        ihtiyath_json: {
          imsak: Number(document.getElementById('ih-imsak').value),
          subuh: Number(document.getElementById('ih-subuh').value),
          terbit: Number(document.getElementById('ih-terbit').value),
          dhuha: Number(document.getElementById('ih-dhuha').value),
          dzuhur: Number(document.getElementById('ih-dzuhur').value),
          ashar: Number(document.getElementById('ih-ashar').value),
          maghrib: Number(document.getElementById('ih-maghrib').value),
          isya: Number(document.getElementById('ih-isya').value)
        },
        iqomah_durations_json: {
          subuh: Number(document.getElementById('iq-subuh').value),
          dzuhur: Number(document.getElementById('iq-dzuhur').value),
          ashar: Number(document.getElementById('iq-ashar').value),
          maghrib: Number(document.getElementById('iq-maghrib').value),
          isya: Number(document.getElementById('iq-isya').value)
        },
        new_admin_pin: document.getElementById('s-new-pin').value.trim() || undefined
      };

      const res = await JSM.apiFetch('/api/mosque/settings', {
        method: 'PUT',
        body: payload
      });
      document.getElementById('s-new-pin').value = '';
      JSM.showToast(res.message, 'success');
      loadMonthlySchedule();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  // Jadwal Bulanan & Sync MySQL
  const monthSelect = document.getElementById('sched-month');
  const yearInput = document.getElementById('sched-year');
  const nowDate = new Date();
  monthSelect.innerHTML = MONTH_LABELS.map((label, i) => `<option value="${i + 1}">${label}</option>`).join('');
  monthSelect.value = String(nowDate.getMonth() + 1);
  yearInput.value = String(nowDate.getFullYear());

  async function loadMonthlySchedule() {
    try {
      const y = Number(yearInput.value);
      const m = Number(monthSelect.value);
      const data = await JSM.apiFetch(`/api/schedules/month?year=${y}&month=${m}`);
      cachedMonthDays = data.days || [];

      const tbody = document.getElementById('schedule-tbody');
      tbody.innerHTML = cachedMonthDays
        .map((d) => {
          const statusBadge = d.is_manual_override
            ? '<span class="badge badge-amber">Manual</span>'
            : d.is_cached
              ? '<span class="badge badge-green">MySQL</span>'
              : '<span class="badge">Otomatis</span>';

          return `
            <tr>
              <td><strong>${d.schedule_date}</strong></td>
              <td>${JSM.formatShortTime(d.imsak)}</td>
              <td>${JSM.formatShortTime(d.subuh)}</td>
              <td>${JSM.formatShortTime(d.terbit)}</td>
              <td>${JSM.formatShortTime(d.dhuha)}</td>
              <td>${JSM.formatShortTime(d.dzuhur)}</td>
              <td>${JSM.formatShortTime(d.ashar)}</td>
              <td>${JSM.formatShortTime(d.maghrib)}</td>
              <td>${JSM.formatShortTime(d.isya)}</td>
              <td>${statusBadge}</td>
              <td>
                <div class="inline-actions">
                  <button class="btn btn-secondary btn-sm" data-edit-sched="${d.schedule_date}">Edit</button>
                  ${d.is_manual_override ? `<button class="btn btn-danger btn-sm" data-reset-sched="${d.schedule_date}">Reset</button>` : ''}
                </div>
              </td>
            </tr>`;
        })
        .join('');
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  }

  monthSelect.addEventListener('change', loadMonthlySchedule);
  yearInput.addEventListener('change', loadMonthlySchedule);

  async function syncSchedules(days) {
    try {
      const res = await JSM.apiFetch('/api/schedules/sync', {
        method: 'POST',
        body: { days }
      });
      JSM.showToast(res.message, 'success');
      loadMonthlySchedule();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  }

  document.getElementById('btn-sync-30').addEventListener('click', () => syncSchedules(30));
  document.getElementById('btn-sync-365').addEventListener('click', () => syncSchedules(365));

  const schedModal = document.getElementById('sched-modal');
  document.getElementById('schedule-tbody').addEventListener('click', async (e) => {
    const editDate = e.target.dataset?.editSched;
    const resetDate = e.target.dataset?.resetSched;

    if (editDate) {
      const row = cachedMonthDays.find((x) => x.schedule_date === editDate);
      if (!row) return;
      document.getElementById('sm-date').value = row.schedule_date;
      document.getElementById('sm-date-label').textContent = row.schedule_date;
      ['imsak', 'subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'].forEach((k) => {
        document.getElementById(`sm-${k}`).value = JSM.formatShortTime(row[k]);
      });
      schedModal.hidden = false;
    }

    if (resetDate) {
      try {
        const res = await JSM.apiFetch(`/api/schedules/${resetDate}`, { method: 'DELETE' });
        JSM.showToast(res.message, 'success');
        loadMonthlySchedule();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  document.getElementById('btn-sm-cancel').addEventListener('click', () => {
    schedModal.hidden = true;
  });

  document.getElementById('sched-edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const dateStr = document.getElementById('sm-date').value;
    try {
      const res = await JSM.apiFetch(`/api/schedules/${dateStr}`, {
        method: 'PUT',
        body: {
          imsak: document.getElementById('sm-imsak').value,
          subuh: document.getElementById('sm-subuh').value,
          terbit: document.getElementById('sm-terbit').value,
          dhuha: document.getElementById('sm-dhuha').value,
          dzuhur: document.getElementById('sm-dzuhur').value,
          ashar: document.getElementById('sm-ashar').value,
          maghrib: document.getElementById('sm-maghrib').value,
          isya: document.getElementById('sm-isya').value
        }
      });
      schedModal.hidden = true;
      JSM.showToast(res.message, 'success');
      loadMonthlySchedule();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  // ==================== TAB 2: GALERI FOTO SLIDE ====================
  function populateMosqueSelects(mosques, formSelectId, filterSelectId) {
    const list = Array.isArray(mosques) ? mosques : [];
    const formSel = document.getElementById(formSelectId);
    const filterSel = document.getElementById(filterSelectId);
    const currentUser = JSM.getUser();

    if (formSel) {
      const prev = formSel.value;
      formSel.innerHTML = list
        .map((m) => `<option value="${m.id}">${JSM.escapeHtml(m.name)}</option>`)
        .join('');
      if (prev && list.some((m) => String(m.id) === String(prev))) {
        formSel.value = prev;
      } else if (currentUser?.mosque_id && list.some((m) => String(m.id) === String(currentUser.mosque_id))) {
        formSel.value = String(currentUser.mosque_id);
      }
      formSel.disabled = list.length <= 1;
    }

    if (filterSel) {
      const prevFilter = filterSel.value;
      const options = [];
      if (list.length > 1) {
        options.push('<option value="all">Semua Masjid</option>');
      }
      for (const m of list) {
        options.push(`<option value="${m.id}">${JSM.escapeHtml(m.name)}</option>`);
      }
      filterSel.innerHTML = options.join('');
      if (prevFilter && Array.from(filterSel.options).some((o) => o.value === prevFilter)) {
        filterSel.value = prevFilter;
      }
    }
  }

  function resetSlideForm() {
    document.getElementById('slide-edit-id').value = '';
    document.getElementById('slide-form-title').textContent = 'Unggah Foto Slide Baru';
    document.getElementById('slide-form-sub').textContent = 'Disarankan resolusi landscape 16:9 (1920x1080 atau 1600x900), format JPG/PNG/WebP/SVG.';
    document.getElementById('slide-file-label').textContent = 'File Foto *';
    const fileInput = document.getElementById('slide-file');
    fileInput.required = true;
    fileInput.value = '';
    document.getElementById('slide-title').value = '';
    document.getElementById('slide-caption').value = '';
    document.getElementById('btn-slide-cancel').hidden = true;
    document.getElementById('btn-slide-submit').textContent = '⬆ Unggah Foto Slide';
  }

  document.getElementById('btn-slide-cancel').addEventListener('click', resetSlideForm);

  document.getElementById('slides-filter-mosque').addEventListener('change', () => {
    loadSlides();
  });

  async function loadSlides(highlightSlideId = null) {
    try {
      const filterVal = document.getElementById('slides-filter-mosque')?.value || '';
      const qs = filterVal ? `?mosque_id=${encodeURIComponent(filterVal)}` : '';
      const data = await JSM.apiFetch(`/api/slides${qs}`);
      cachedSlides = data.slides || [];
      populateMosqueSelects(data.mosques || [], 'slide-mosque-id', 'slides-filter-mosque');
      document.getElementById('slides-count').textContent = `${cachedSlides.length} foto`;

      const grid = document.getElementById('slides-grid');
      if (!cachedSlides.length) {
        grid.innerHTML = '<p class="card-sub">Belum ada foto slide untuk masjid yang dipilih.</p>';
        return;
      }

      grid.innerHTML = cachedSlides
        .map(
          (s, idx) => `
          <div class="slide-card" data-slide-card="${s.id}">
            <img class="slide-thumb" src="${JSM.escapeHtml(s.image_path)}" alt="${JSM.escapeHtml(s.title)}" />
            <div class="slide-body">
              <div class="inline-actions" style="justify-content:space-between;">
                <span class="badge badge-blue">🕌 ${JSM.escapeHtml(s.mosque_name || 'Masjid #' + s.mosque_id)}</span>
                <span class="badge ${s.is_active ? 'badge-green' : 'badge-red'}">${s.is_active ? 'Aktif' : 'Nonaktif'}</span>
              </div>
              <strong>${JSM.escapeHtml(s.title || '(Tanpa Judul)')}</strong>
              <p>${JSM.escapeHtml(s.caption || '—')}</p>
              <small style="color:#64748b">Urutan #${s.sort_order}</small>
            </div>
            <div class="slide-card-actions">
              <div class="inline-actions">
                <button class="btn btn-secondary btn-sm" data-slide-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''}>↑</button>
                <button class="btn btn-secondary btn-sm" data-slide-move="${idx}:1" ${idx === cachedSlides.length - 1 ? 'disabled' : ''}>↓</button>
                <button class="btn btn-secondary btn-sm" data-slide-edit="${s.id}">Edit</button>
                <button class="btn btn-secondary btn-sm" data-slide-toggle="${s.id}">${s.is_active ? 'Off' : 'On'}</button>
              </div>
              <button class="btn btn-danger btn-sm" data-slide-del="${s.id}">Hapus</button>
            </div>
          </div>`
        )
        .join('');

      if (highlightSlideId) {
        const targetCard = grid.querySelector(`[data-slide-card="${highlightSlideId}"]`);
        if (targetCard) {
          targetCard.classList.add('just-uploaded');
          targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => targetCard.classList.remove('just-uploaded'), 4500);
        }
      }
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  }

  document.getElementById('slide-upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('slide-edit-id').value;
    const fileInput = document.getElementById('slide-file');
    if (!editId && !fileInput.files.length) {
      JSM.showToast('Pilih file foto slide terlebih dahulu.', 'error');
      return;
    }

    const fd = new FormData();
    if (fileInput.files.length) {
      fd.append('image', fileInput.files[0]);
    }
    const chosenMosqueId = document.getElementById('slide-mosque-id').value;
    fd.append('mosque_id', chosenMosqueId);
    fd.append('title', document.getElementById('slide-title').value.trim());
    fd.append('caption', document.getElementById('slide-caption').value.trim());

    try {
      const res = editId
        ? await JSM.apiFetch(`/api/slides/${editId}`, { method: 'PUT', body: fd })
        : await JSM.apiFetch('/api/slides', { method: 'POST', body: fd });
      const savedSlide = res.slide;
      const orderInfo = savedSlide?.sort_order ? ` (Urutan #${savedSlide.sort_order})` : '';
      JSM.showToast(`${res.message}${orderInfo}`, 'success');
      resetSlideForm();

      // Pastikan filter masjid tidak menyembunyikan slide yang baru diunggah
      const filterSel = document.getElementById('slides-filter-mosque');
      if (filterSel && filterSel.value && filterSel.value !== 'all' && String(filterSel.value) !== String(chosenMosqueId)) {
        filterSel.value = String(chosenMosqueId);
      }

      await loadSlides(savedSlide?.id || null);
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('slides-grid').addEventListener('click', async (e) => {
    const moveVal = e.target.dataset?.slideMove;
    const editId = e.target.dataset?.slideEdit;
    const toggleId = e.target.dataset?.slideToggle;
    const delId = e.target.dataset?.slideDel;

    if (moveVal) {
      const [idx, dir] = moveVal.split(':').map(Number);
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= cachedSlides.length) return;
      const arr = [...cachedSlides];
      [arr[idx], arr[swapIdx]] = [arr[swapIdx], arr[idx]];
      const order = arr.map((item, i) => ({ id: item.id, sort_order: i + 1 }));
      try {
        await JSM.apiFetch('/api/slides/reorder/batch', { method: 'PUT', body: { order } });
        JSM.showToast('Urutan slide diperbarui.', 'success');
        loadSlides();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (editId) {
      const s = cachedSlides.find((x) => String(x.id) === String(editId));
      if (!s) return;
      document.getElementById('slide-edit-id').value = s.id;
      document.getElementById('slide-form-title').textContent = `Edit Foto Slide #${s.id}`;
      document.getElementById('slide-form-sub').textContent = 'Ubah masjid tujuan, judul, keterangan, atau pilih gambar baru jika ingin mengganti foto.';
      document.getElementById('slide-file-label').textContent = 'Ganti File Foto (Opsional)';
      const fileInput = document.getElementById('slide-file');
      fileInput.required = false;
      fileInput.value = '';
      document.getElementById('slide-mosque-id').value = String(s.mosque_id);
      document.getElementById('slide-title').value = s.title || '';
      document.getElementById('slide-caption').value = s.caption || '';
      document.getElementById('btn-slide-cancel').hidden = false;
      document.getElementById('btn-slide-submit').textContent = '💾 Simpan Perubahan Slide';
      document.getElementById('slide-title').focus();
    }

    if (toggleId) {
      const s = cachedSlides.find((x) => String(x.id) === String(toggleId));
      if (!s) return;
      try {
        await JSM.apiFetch(`/api/slides/${s.id}`, {
          method: 'PUT',
          body: { is_active: s.is_active ? 0 : 1 }
        });
        loadSlides();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (delId && confirm('Hapus foto slide ini?')) {
      try {
        const res = await JSM.apiFetch(`/api/slides/${delId}`, { method: 'DELETE' });
        JSM.showToast(res.message, 'success');
        if (document.getElementById('slide-edit-id').value === String(delId)) {
          resetSlideForm();
        }
        loadSlides();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  // ==================== TAB 3: RUNNING TEXT ====================
  document.getElementById('running-filter-mosque').addEventListener('change', () => {
    loadRunningTexts();
  });

  async function loadRunningTexts() {
    try {
      const filterVal = document.getElementById('running-filter-mosque')?.value || '';
      const qs = filterVal ? `?mosque_id=${encodeURIComponent(filterVal)}` : '';
      const data = await JSM.apiFetch(`/api/running-texts${qs}`);
      cachedRunning = data.runningTexts || [];
      populateMosqueSelects(data.mosques || [], 'running-mosque-id', 'running-filter-mosque');
      const tbody = document.getElementById('running-tbody');

      if (!cachedRunning.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Belum ada running text untuk masjid yang dipilih.</td></tr>';
        return;
      }

      tbody.innerHTML = cachedRunning
        .map(
          (r) => `
          <tr>
            <td><strong>#${r.sort_order}</strong></td>
            <td><span class="badge badge-blue">🕌 ${JSM.escapeHtml(r.mosque_name || 'Masjid #' + r.mosque_id)}</span></td>
            <td>${JSM.escapeHtml(r.content)}</td>
            <td><span class="badge ${r.is_active ? 'badge-green' : 'badge-red'}">${r.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
            <td>
              <div class="inline-actions">
                <button class="btn btn-secondary btn-sm" data-rt-edit="${r.id}">Edit</button>
                <button class="btn btn-secondary btn-sm" data-rt-toggle="${r.id}">${r.is_active ? 'Off' : 'On'}</button>
                <button class="btn btn-danger btn-sm" data-rt-del="${r.id}">Hapus</button>
              </div>
            </td>
          </tr>`
        )
        .join('');
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  }

  function resetRunningForm() {
    document.getElementById('running-edit-id').value = '';
    document.getElementById('running-form-title').textContent = 'Tambah Running Text Pengumuman';
    document.getElementById('running-content').value = '';
    document.getElementById('running-order').value = cachedRunning.length + 1;
    document.getElementById('running-active').checked = true;
    document.getElementById('btn-running-cancel').hidden = true;
  }

  document.getElementById('btn-running-cancel').addEventListener('click', resetRunningForm);

  document.getElementById('running-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('running-edit-id').value;
    const payload = {
      mosque_id: Number(document.getElementById('running-mosque-id').value),
      content: document.getElementById('running-content').value.trim(),
      sort_order: Number(document.getElementById('running-order').value),
      is_active: document.getElementById('running-active').checked ? 1 : 0
    };

    try {
      const res = editId
        ? await JSM.apiFetch(`/api/running-texts/${editId}`, { method: 'PUT', body: payload })
        : await JSM.apiFetch('/api/running-texts', { method: 'POST', body: payload });
      JSM.showToast(res.message, 'success');
      resetRunningForm();
      loadRunningTexts();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('running-tbody').addEventListener('click', async (e) => {
    const editId = e.target.dataset?.rtEdit;
    const toggleId = e.target.dataset?.rtToggle;
    const delId = e.target.dataset?.rtDel;

    if (editId) {
      const r = cachedRunning.find((x) => String(x.id) === String(editId));
      if (!r) return;
      document.getElementById('running-edit-id').value = r.id;
      document.getElementById('running-form-title').textContent = `Edit Running Text #${r.id}`;
      document.getElementById('running-mosque-id').value = String(r.mosque_id);
      document.getElementById('running-content').value = r.content;
      document.getElementById('running-order').value = r.sort_order;
      document.getElementById('running-active').checked = Boolean(r.is_active);
      document.getElementById('btn-running-cancel').hidden = false;
      document.getElementById('running-content').focus();
    }

    if (toggleId) {
      const r = cachedRunning.find((x) => String(x.id) === String(toggleId));
      if (!r) return;
      try {
        await JSM.apiFetch(`/api/running-texts/${r.id}`, {
          method: 'PUT',
          body: { is_active: r.is_active ? 0 : 1 }
        });
        loadRunningTexts();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (delId && confirm('Hapus running text ini?')) {
      try {
        const res = await JSM.apiFetch(`/api/running-texts/${delId}`, { method: 'DELETE' });
        JSM.showToast(res.message, 'success');
        loadRunningTexts();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  // ==================== TAB 4: AUDIO ADZAN & MUROTAL ====================
  function formatAudioDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    if (!total) return '—';
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mmss = h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${mmss} (${total} dtk)`;
  }

  function formatShortDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    if (!total) return '—';
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function playPreviewUrl(url) {
    if (!url) {
      JSM.showToast('File audio belum dipilih.', 'error');
      return;
    }
    audioPreview.src = url;
    audioPreview.currentTime = 0;
    audioPreview.play().catch((err) => JSM.showToast('Gagal memutar audio: ' + err.message, 'error'));
  }

  document.getElementById('btn-stop-preview').addEventListener('click', () => {
    audioPreview.pause();
    audioPreview.currentTime = 0;
  });

  // Auto-deteksi durasi audio saat admin memilih file MP3/WAV/OGG/M4A
  document.getElementById('audio-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const tempUrl = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        document.getElementById('audio-duration').value = String(Math.round(probe.duration));
      }
      URL.revokeObjectURL(tempUrl);
    };
    probe.onerror = () => URL.revokeObjectURL(tempUrl);
    probe.src = tempUrl;
  });

  function resetAudioForm() {
    document.getElementById('audio-edit-id').value = '';
    document.getElementById('audio-form-title').textContent = 'Unggah File Audio Adzan / Murotal (MP3 / WAV / OGG / M4A)';
    document.getElementById('audio-form-sub').textContent = 'Durasi audio terdeteksi otomatis saat memilih file dan dapat disesuaikan manual.';
    document.getElementById('audio-file-label').textContent = 'File Audio *';
    const fileInput = document.getElementById('audio-file');
    fileInput.required = true;
    fileInput.value = '';
    document.getElementById('audio-title').value = '';
    document.getElementById('audio-type').value = 'adzan_regular';
    document.getElementById('audio-duration').value = '0';
    document.getElementById('audio-set-active').checked = false;
    document.getElementById('btn-audio-cancel').hidden = true;
    document.getElementById('btn-audio-submit').textContent = '⬆ Unggah File Audio';
  }

  document.getElementById('btn-audio-cancel').addEventListener('click', resetAudioForm);

  async function loadAudioAndMurotal() {
    try {
      const [audioData, murotalData, preAdzanData] = await Promise.all([
        JSM.apiFetch('/api/audio'),
        JSM.apiFetch('/api/murotal'),
        JSM.apiFetch('/api/pre-adzan')
      ]);

      cachedAudio = audioData.audioFiles || [];
      cachedMurotal = murotalData.schedules || [];
      cachedPreAdzan = preAdzanData.schedules || [];

      const regCandidates = cachedAudio.filter((a) => a.type === 'adzan_regular' || a.type === 'adzan_subuh');
      const subuhCandidates = cachedAudio.filter((a) => a.type === 'adzan_subuh' || a.type === 'adzan_regular');
      const murotalCandidates = cachedAudio.filter((a) => a.type === 'murotal' || a.type === 'tarhim');
      const preAdzanCandidates = cachedAudio.filter((a) => a.type === 'tarhim' || a.type === 'murotal');

      const regSel = document.getElementById('active-adzan-reg');
      const subuhSel = document.getElementById('active-adzan-subuh');
      const murSel = document.getElementById('murotal-audio-select');
      const paSel = document.getElementById('preadzan-audio-select');

      regSel.innerHTML = regCandidates.length
        ? regCandidates.map((a) => `<option value="${a.id}">${JSM.escapeHtml(a.title)} (${a.type} • ${formatShortDuration(a.duration_seconds)})</option>`).join('')
        : '<option value="">Belum ada file adzan</option>';
      if (audioData.active_adzan_audio_id) regSel.value = String(audioData.active_adzan_audio_id);

      subuhSel.innerHTML = subuhCandidates.length
        ? subuhCandidates.map((a) => `<option value="${a.id}">${JSM.escapeHtml(a.title)} (${a.type} • ${formatShortDuration(a.duration_seconds)})</option>`).join('')
        : '<option value="">Belum ada file adzan Subuh</option>';
      if (audioData.active_adzan_subuh_audio_id) subuhSel.value = String(audioData.active_adzan_subuh_audio_id);

      const murotalListForSelect = murotalCandidates.length ? murotalCandidates : cachedAudio;
      murSel.innerHTML = murotalListForSelect.length
        ? murotalListForSelect.map((a) => `<option value="${a.id}">${JSM.escapeHtml(a.title)} (${formatShortDuration(a.duration_seconds)})</option>`).join('')
        : '<option value="">Unggah file audio murotal terlebih dahulu</option>';

      const paListForSelect = preAdzanCandidates.length ? preAdzanCandidates : cachedAudio;
      paSel.innerHTML = paListForSelect.length
        ? paListForSelect.map((a) => `<option value="${a.id}">${JSM.escapeHtml(a.title)} (${a.type} • ${formatShortDuration(a.duration_seconds)})</option>`).join('')
        : '<option value="">Unggah file audio tarhim/murotal terlebih dahulu</option>';

      // Render tabel pustaka audio
      const typeLabels = {
        adzan_regular: '<span class="badge badge-amber">Adzan Reguler</span>',
        adzan_subuh: '<span class="badge badge-blue">Adzan Subuh</span>',
        tarhim: '<span class="badge badge-purple">Tarhim / Pra-Adzan</span>',
        murotal: '<span class="badge badge-green">Murotal</span>'
      };

      const audioTbody = document.getElementById('audio-tbody');
      audioTbody.innerHTML = cachedAudio.length
        ? cachedAudio
            .map((a) => {
              const kb = a.file_size ? `${(a.file_size / 1024).toFixed(0)} KB` : '—';
              const isActReg = a.id === audioData.active_adzan_audio_id ? ' <span class="badge badge-green">Adzan Aktif</span>' : '';
              const isActSubuh = a.id === audioData.active_adzan_subuh_audio_id ? ' <span class="badge badge-blue">Subuh Aktif</span>' : '';
              return `
                <tr>
                  <td><strong>${JSM.escapeHtml(a.title)}</strong>${isActReg}${isActSubuh}</td>
                  <td>${typeLabels[a.type] || a.type}</td>
                  <td><span class="badge">${formatAudioDuration(a.duration_seconds)}</span></td>
                  <td>${kb}</td>
                  <td>
                    <button type="button" class="btn btn-secondary btn-sm" data-audio-play="${JSM.escapeHtml(a.file_path)}">▶ Test Play</button>
                  </td>
                  <td>
                    <div class="inline-actions">
                      <button type="button" class="btn btn-secondary btn-sm" data-audio-edit="${a.id}">Edit</button>
                      <button type="button" class="btn btn-danger btn-sm" data-audio-del="${a.id}">Hapus</button>
                    </div>
                  </td>
                </tr>`;
            })
            .join('')
        : '<tr><td colspan="6" class="empty-cell">Belum ada file audio.</td></tr>';

      // Render tabel jadwal Tarhim / Pra-Adzan
      const preAdzanTbody = document.getElementById('preadzan-tbody');
      preAdzanTbody.innerHTML = cachedPreAdzan.length
        ? cachedPreAdzan
            .map((pa) => {
              const daysText = String(pa.days_of_week || '')
                .split(',')
                .map((d) => DAY_LABELS[Number(d)] || '')
                .filter(Boolean)
                .join(', ');
              const durLabel = Number(pa.play_duration_seconds) > 0
                ? `<span class="badge badge-amber">Batas ${formatAudioDuration(pa.play_duration_seconds)}</span>`
                : `<span class="badge">Penuh (${formatShortDuration(pa.audio_duration_seconds)})</span>`;
              return `
                <tr>
                  <td><span class="badge badge-purple">${JSM.escapeHtml(PRAYER_LABELS_MAP[pa.prayer_key] || pa.prayer_key)}</span></td>
                  <td><strong>-${pa.minutes_before} menit</strong></td>
                  <td>${JSM.escapeHtml(pa.title)}</td>
                  <td>${JSM.escapeHtml(pa.audio_title)}</td>
                  <td>${durLabel}</td>
                  <td>${JSM.escapeHtml(daysText)}</td>
                  <td><span class="badge ${pa.is_enabled ? 'badge-green' : 'badge-red'}">${pa.is_enabled ? 'Aktif' : 'Nonaktif'}</span></td>
                  <td>
                    <div class="inline-actions">
                      <button class="btn btn-secondary btn-sm" data-audio-play="${JSM.escapeHtml(pa.file_path)}">▶</button>
                      <button class="btn btn-secondary btn-sm" data-pa-edit="${pa.id}">Edit</button>
                      <button class="btn btn-secondary btn-sm" data-pa-toggle="${pa.id}">${pa.is_enabled ? 'Off' : 'On'}</button>
                      <button class="btn btn-danger btn-sm" data-pa-del="${pa.id}">Hapus</button>
                    </div>
                  </td>
                </tr>`;
            })
            .join('')
        : '<tr><td colspan="8" class="empty-cell">Belum ada jadwal Tarhim / audio sebelum adzan.</td></tr>';

      // Render tabel jadwal murotal
      const murotalTbody = document.getElementById('murotal-tbody');
      murotalTbody.innerHTML = cachedMurotal.length
        ? cachedMurotal
            .map((ms) => {
              const daysText = String(ms.days_of_week || '')
                .split(',')
                .map((d) => DAY_LABELS[Number(d)] || '')
                .filter(Boolean)
                .join(', ');
              const durLabel = Number(ms.play_duration_seconds) > 0
                ? `<span class="badge badge-amber">Batas ${formatAudioDuration(ms.play_duration_seconds)}</span>`
                : `<span class="badge">Penuh (${formatShortDuration(ms.audio_duration_seconds)})</span>`;
              return `
                <tr>
                  <td><strong>${JSM.formatShortTime(ms.play_time)}</strong></td>
                  <td>${JSM.escapeHtml(ms.title)}</td>
                  <td>${JSM.escapeHtml(ms.audio_title)}</td>
                  <td>${durLabel}</td>
                  <td>${JSM.escapeHtml(daysText)}</td>
                  <td><span class="badge ${ms.is_enabled ? 'badge-green' : 'badge-red'}">${ms.is_enabled ? 'Aktif' : 'Nonaktif'}</span></td>
                  <td>
                    <div class="inline-actions">
                      <button class="btn btn-secondary btn-sm" data-audio-play="${JSM.escapeHtml(ms.file_path)}">▶</button>
                      <button class="btn btn-secondary btn-sm" data-m-edit="${ms.id}">Edit</button>
                      <button class="btn btn-secondary btn-sm" data-m-toggle="${ms.id}">${ms.is_enabled ? 'Off' : 'On'}</button>
                      <button class="btn btn-danger btn-sm" data-m-del="${ms.id}">Hapus</button>
                    </div>
                  </td>
                </tr>`;
            })
            .join('')
        : '<tr><td colspan="7" class="empty-cell">Belum ada jadwal murotal otomatis.</td></tr>';
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  }

  document.getElementById('btn-test-adzan-reg').addEventListener('click', () => {
    const id = Number(document.getElementById('active-adzan-reg').value);
    const audio = cachedAudio.find((a) => a.id === id);
    playPreviewUrl(audio?.file_path);
  });

  document.getElementById('btn-test-adzan-subuh').addEventListener('click', () => {
    const id = Number(document.getElementById('active-adzan-subuh').value);
    const audio = cachedAudio.find((a) => a.id === id);
    playPreviewUrl(audio?.file_path);
  });

  document.getElementById('btn-save-active-adzan').addEventListener('click', async () => {
    try {
      const res = await JSM.apiFetch('/api/audio/active-adzan', {
        method: 'PUT',
        body: {
          active_adzan_audio_id: Number(document.getElementById('active-adzan-reg').value) || null,
          active_adzan_subuh_audio_id: Number(document.getElementById('active-adzan-subuh').value) || null
        }
      });
      JSM.showToast(res.message, 'success');
      loadAudioAndMurotal();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('audio-upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('audio-edit-id').value;
    const fileInput = document.getElementById('audio-file');

    if (!editId && !fileInput.files.length) {
      JSM.showToast('Pilih file audio terlebih dahulu.', 'error');
      return;
    }

    const fd = new FormData();
    if (fileInput.files.length) {
      fd.append('audio', fileInput.files[0]);
    }
    fd.append('title', document.getElementById('audio-title').value.trim());
    fd.append('type', document.getElementById('audio-type').value);
    fd.append('duration_seconds', String(Math.max(0, Number(document.getElementById('audio-duration').value) || 0)));
    fd.append('set_as_active', document.getElementById('audio-set-active').checked ? '1' : '0');

    try {
      const res = editId
        ? await JSM.apiFetch(`/api/audio/${editId}`, { method: 'PUT', body: fd })
        : await JSM.apiFetch('/api/audio', { method: 'POST', body: fd });
      JSM.showToast(res.message, 'success');
      resetAudioForm();
      loadAudioAndMurotal();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('audio-tbody').addEventListener('click', async (e) => {
    const playPath = e.target.dataset?.audioPlay;
    const editId = e.target.dataset?.audioEdit;
    const delId = e.target.dataset?.audioDel;
    if (playPath) playPreviewUrl(playPath);

    if (editId) {
      const a = cachedAudio.find((x) => String(x.id) === String(editId));
      if (!a) return;
      document.getElementById('audio-edit-id').value = a.id;
      document.getElementById('audio-form-title').textContent = `Edit Audio: ${a.title}`;
      document.getElementById('audio-form-sub').textContent = 'Ubah judul, kategori, durasi (detik), atau pilih file baru jika ingin mengganti audionya.';
      document.getElementById('audio-file-label').textContent = 'Ganti File Audio (Opsional)';
      const fileInput = document.getElementById('audio-file');
      fileInput.required = false;
      fileInput.value = '';
      document.getElementById('audio-title').value = a.title;
      document.getElementById('audio-type').value = a.type;
      document.getElementById('audio-duration').value = String(a.duration_seconds || 0);
      document.getElementById('audio-set-active').checked = false;
      document.getElementById('btn-audio-cancel').hidden = false;
      document.getElementById('btn-audio-submit').textContent = '💾 Simpan Perubahan Audio';
      document.getElementById('audio-title').focus();
    }

    if (delId && confirm('Hapus file audio ini? Jadwal murotal yang memakai file ini juga akan terhapus.')) {
      try {
        const res = await JSM.apiFetch(`/api/audio/${delId}`, { method: 'DELETE' });
        JSM.showToast(res.message, 'success');
        if (document.getElementById('audio-edit-id').value === String(delId)) {
          resetAudioForm();
        }
        loadAudioAndMurotal();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  // ==================== JADWAL TARHIM / AUDIO SEBELUM ADZAN ====================
  document.querySelectorAll('[data-preadzan-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('preadzan-minutes').value = btn.dataset.preadzanMin;
    });
  });

  document.querySelectorAll('[data-pa-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const set = new Set(btn.dataset.paDays.split(','));
      document.querySelectorAll('input[name="preadzan_day"]').forEach((cb) => {
        cb.checked = set.has(cb.value);
      });
    });
  });

  function resetPreAdzanForm() {
    document.getElementById('preadzan-edit-id').value = '';
    document.getElementById('preadzan-form-title').textContent = 'Jadwal Tarhim & Audio Sebelum Adzan';
    document.getElementById('preadzan-title').value = '';
    document.getElementById('preadzan-prayer').value = 'subuh';
    document.getElementById('preadzan-minutes').value = '5';
    document.getElementById('preadzan-duration').value = '0';
    document.getElementById('preadzan-enabled').checked = true;
    document.querySelectorAll('input[name="preadzan_day"]').forEach((cb) => { cb.checked = true; });
    document.getElementById('btn-preadzan-cancel').hidden = true;
  }

  document.getElementById('btn-preadzan-cancel').addEventListener('click', resetPreAdzanForm);

  document.getElementById('preadzan-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('preadzan-edit-id').value;
    const selectedDays = Array.from(document.querySelectorAll('input[name="preadzan_day"]:checked')).map((c) => c.value);
    if (!selectedDays.length) {
      JSM.showToast('Pilih minimal 1 hari aktif.', 'error');
      return;
    }

    const payload = {
      title: document.getElementById('preadzan-title').value.trim(),
      audio_file_id: Number(document.getElementById('preadzan-audio-select').value),
      prayer_key: document.getElementById('preadzan-prayer').value,
      minutes_before: Math.max(1, Number(document.getElementById('preadzan-minutes').value) || 5),
      play_duration_seconds: Math.max(0, Number(document.getElementById('preadzan-duration').value) || 0),
      days_of_week: selectedDays.join(','),
      is_enabled: document.getElementById('preadzan-enabled').checked ? 1 : 0
    };

    try {
      const res = editId
        ? await JSM.apiFetch(`/api/pre-adzan/${editId}`, { method: 'PUT', body: payload })
        : await JSM.apiFetch('/api/pre-adzan', { method: 'POST', body: payload });
      JSM.showToast(res.message, 'success');
      resetPreAdzanForm();
      loadAudioAndMurotal();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('preadzan-tbody').addEventListener('click', async (e) => {
    const playPath = e.target.dataset?.audioPlay;
    const editId = e.target.dataset?.paEdit;
    const toggleId = e.target.dataset?.paToggle;
    const delId = e.target.dataset?.paDel;

    if (playPath) playPreviewUrl(playPath);

    if (editId) {
      const pa = cachedPreAdzan.find((x) => String(x.id) === String(editId));
      if (!pa) return;
      document.getElementById('preadzan-edit-id').value = pa.id;
      document.getElementById('preadzan-form-title').textContent = `Edit Jadwal Tarhim: ${pa.title}`;
      document.getElementById('preadzan-title').value = pa.title;
      document.getElementById('preadzan-audio-select').value = String(pa.audio_file_id);
      document.getElementById('preadzan-prayer').value = pa.prayer_key;
      document.getElementById('preadzan-minutes').value = String(pa.minutes_before || 5);
      document.getElementById('preadzan-duration').value = String(pa.play_duration_seconds || 0);
      document.getElementById('preadzan-enabled').checked = Boolean(pa.is_enabled);
      const daySet = new Set(String(pa.days_of_week).split(','));
      document.querySelectorAll('input[name="preadzan_day"]').forEach((cb) => {
        cb.checked = daySet.has(cb.value);
      });
      document.getElementById('btn-preadzan-cancel').hidden = false;
      document.getElementById('preadzan-title').focus();
    }

    if (toggleId) {
      const pa = cachedPreAdzan.find((x) => String(x.id) === String(toggleId));
      if (!pa) return;
      try {
        await JSM.apiFetch(`/api/pre-adzan/${pa.id}`, {
          method: 'PUT',
          body: { is_enabled: pa.is_enabled ? 0 : 1 }
        });
        loadAudioAndMurotal();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (delId && confirm('Hapus jadwal Tarhim ini?')) {
      try {
        const res = await JSM.apiFetch(`/api/pre-adzan/${delId}`, { method: 'DELETE' });
        JSM.showToast(res.message, 'success');
        if (document.getElementById('preadzan-edit-id').value === String(delId)) {
          resetPreAdzanForm();
        }
        loadAudioAndMurotal();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  // Preset durasi putar murotal
  document.querySelectorAll('[data-murotal-dur]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('murotal-duration').value = btn.dataset.murotalDur;
    });
  });

  // Preset tombol hari murotal
  document.querySelectorAll('[data-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const set = new Set(btn.dataset.days.split(','));
      document.querySelectorAll('input[name="murotal_day"]').forEach((cb) => {
        cb.checked = set.has(cb.value);
      });
    });
  });

  function resetMurotalForm() {
    document.getElementById('murotal-edit-id').value = '';
    document.getElementById('murotal-form-title').textContent = 'Jadwal Pemutaran Murotal Otomatis';
    document.getElementById('murotal-title').value = '';
    document.getElementById('murotal-time').value = '11:15';
    document.getElementById('murotal-duration').value = '0';
    document.getElementById('murotal-enabled').checked = true;
    document.querySelectorAll('input[name="murotal_day"]').forEach((cb) => { cb.checked = true; });
    document.getElementById('btn-murotal-cancel').hidden = true;
  }

  document.getElementById('btn-murotal-cancel').addEventListener('click', resetMurotalForm);

  document.getElementById('murotal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('murotal-edit-id').value;
    const selectedDays = Array.from(document.querySelectorAll('input[name="murotal_day"]:checked')).map((c) => c.value);
    if (!selectedDays.length) {
      JSM.showToast('Pilih minimal 1 hari aktif.', 'error');
      return;
    }

    const payload = {
      title: document.getElementById('murotal-title').value.trim(),
      audio_file_id: Number(document.getElementById('murotal-audio-select').value),
      play_time: document.getElementById('murotal-time').value,
      play_duration_seconds: Math.max(0, Number(document.getElementById('murotal-duration').value) || 0),
      days_of_week: selectedDays.join(','),
      is_enabled: document.getElementById('murotal-enabled').checked ? 1 : 0
    };

    try {
      const res = editId
        ? await JSM.apiFetch(`/api/murotal/${editId}`, { method: 'PUT', body: payload })
        : await JSM.apiFetch('/api/murotal', { method: 'POST', body: payload });
      JSM.showToast(res.message, 'success');
      resetMurotalForm();
      loadAudioAndMurotal();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('murotal-tbody').addEventListener('click', async (e) => {
    const playPath = e.target.dataset?.audioPlay;
    const editId = e.target.dataset?.mEdit;
    const toggleId = e.target.dataset?.mToggle;
    const delId = e.target.dataset?.mDel;

    if (playPath) playPreviewUrl(playPath);

    if (editId) {
      const ms = cachedMurotal.find((x) => String(x.id) === String(editId));
      if (!ms) return;
      document.getElementById('murotal-edit-id').value = ms.id;
      document.getElementById('murotal-form-title').textContent = `Edit Jadwal Murotal: ${ms.title}`;
      document.getElementById('murotal-title').value = ms.title;
      document.getElementById('murotal-audio-select').value = String(ms.audio_file_id);
      document.getElementById('murotal-time').value = JSM.formatShortTime(ms.play_time);
      document.getElementById('murotal-duration').value = String(ms.play_duration_seconds || 0);
      document.getElementById('murotal-enabled').checked = Boolean(ms.is_enabled);
      const daySet = new Set(String(ms.days_of_week).split(','));
      document.querySelectorAll('input[name="murotal_day"]').forEach((cb) => {
        cb.checked = daySet.has(cb.value);
      });
      document.getElementById('btn-murotal-cancel').hidden = false;
    }

    if (toggleId) {
      const ms = cachedMurotal.find((x) => String(x.id) === String(toggleId));
      if (!ms) return;
      try {
        await JSM.apiFetch(`/api/murotal/${ms.id}`, {
          method: 'PUT',
          body: { is_enabled: ms.is_enabled ? 0 : 1 }
        });
        loadAudioAndMurotal();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (delId && confirm('Hapus jadwal murotal ini?')) {
      try {
        const res = await JSM.apiFetch(`/api/murotal/${delId}`, { method: 'DELETE' });
        JSM.showToast(res.message, 'success');
        loadAudioAndMurotal();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  // ==================== TAB 5: MULTI-MASJID & AKUN PENGGUNA ====================
  async function loadUsersAndMosques() {
    try {
      const [usersData, mosquesData] = await Promise.all([
        JSM.apiFetch('/api/users'),
        JSM.apiFetch('/api/mosque/all')
      ]);

      const users = usersData.users || [];
      document.getElementById('users-tbody').innerHTML = users
        .map(
          (u) => `
          <tr>
            <td><strong>${JSM.escapeHtml(u.username)}</strong></td>
            <td>${JSM.escapeHtml(u.full_name || '—')}</td>
            <td><span class="badge ${u.role === 'tv_display' ? 'badge-blue' : 'badge-amber'}">${JSM.escapeHtml(u.role)}</span></td>
            <td><span class="badge ${u.is_active ? 'badge-green' : 'badge-red'}">${u.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
            <td>${JSM.escapeHtml(u.last_login_at || 'Belum pernah')}</td>
            <td>
              <div class="inline-actions">
                <button class="btn btn-secondary btn-sm" data-user-resetpw="${u.id}">Reset PW</button>
                <button class="btn btn-secondary btn-sm" data-user-toggle="${u.id}:${u.is_active ? 0 : 1}">${u.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                <button class="btn btn-danger btn-sm" data-user-del="${u.id}">Hapus</button>
              </div>
            </td>
          </tr>`
        )
        .join('');

      const mosques = mosquesData.mosques || [];
      const currentUser = JSM.getUser();
      document.getElementById('mosques-tbody').innerHTML = mosques
        .map((m) => {
          const canEdit = currentUser?.role === 'super_admin' || Number(currentUser?.mosque_id) === Number(m.id);
          return `
          <tr>
            <td>#${m.id}</td>
            <td><strong>${JSM.escapeHtml(m.name)}</strong><br/><small style="color:#64748b">${JSM.escapeHtml(m.code)}</small></td>
            <td>${JSM.escapeHtml(m.organization || '—')}</td>
            <td>${JSM.escapeHtml(m.city)}</td>
            <td>${JSM.escapeHtml(m.timezone)}</td>
            <td>${m.latitude}, ${m.longitude}</td>
            <td><span class="badge badge-green">${m.users_count} akun</span></td>
            <td><span class="badge ${m.is_active ? 'badge-green' : 'badge-red'}">${m.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
            <td>
              ${canEdit ? `<button type="button" class="btn btn-secondary btn-sm" data-mosque-edit="${m.id}">✏ Edit</button>` : '<span class="badge">Masjid Lain</span>'}
            </td>
          </tr>`;
        })
        .join('');
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  }

  document.getElementById('user-create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await JSM.apiFetch('/api/users', {
        method: 'POST',
        body: {
          username: document.getElementById('u-username').value.trim(),
          full_name: document.getElementById('u-fullname').value.trim(),
          password: document.getElementById('u-password').value,
          role: document.getElementById('u-role').value
        }
      });
      JSM.showToast(res.message, 'success');
      e.target.reset();
      loadUsersAndMosques();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('users-tbody').addEventListener('click', async (e) => {
    const resetId = e.target.dataset?.userResetpw;
    const toggleVal = e.target.dataset?.userToggle;
    const delId = e.target.dataset?.userDel;

    if (resetId) {
      const newPw = prompt('Masukkan password baru (minimal 6 karakter):');
      if (!newPw || newPw.length < 6) {
        if (newPw !== null) JSM.showToast('Password minimal 6 karakter.', 'error');
        return;
      }
      try {
        const res = await JSM.apiFetch(`/api/users/${resetId}`, {
          method: 'PUT',
          body: { password: newPw }
        });
        JSM.showToast(res.message, 'success');
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (toggleVal) {
      const [id, nextActive] = toggleVal.split(':').map(Number);
      try {
        await JSM.apiFetch(`/api/users/${id}`, { method: 'PUT', body: { is_active: nextActive } });
        loadUsersAndMosques();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (delId && confirm('Hapus akun pengguna ini?')) {
      try {
        const res = await JSM.apiFetch(`/api/users/${delId}`, { method: 'DELETE' });
        JSM.showToast(res.message, 'success');
        loadUsersAndMosques();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  document.getElementById('new-mosque-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await JSM.apiFetch('/api/mosque/create', {
        method: 'POST',
        body: {
          name: document.getElementById('nm-name').value.trim(),
          organization: document.getElementById('nm-org').value.trim(),
          city: document.getElementById('nm-city').value.trim(),
          latitude: Number(document.getElementById('nm-lat').value),
          longitude: Number(document.getElementById('nm-lng').value),
          timezone: document.getElementById('nm-tz').value,
          admin_username: document.getElementById('nm-admin-user').value.trim(),
          admin_password: document.getElementById('nm-admin-pass').value,
          admin_pin: document.getElementById('nm-pin').value.trim() || '123456',
          tv_username: document.getElementById('nm-tv-user').value.trim() || undefined,
          tv_password: document.getElementById('nm-tv-pass').value || undefined
        }
      });
      JSM.showToast(res.message, 'success');
      e.target.reset();
      document.getElementById('nm-org').value = 'Dompet Dhuafa';
      document.getElementById('nm-admin-user').value = 'admin';
      document.getElementById('nm-pin').value = '123456';
      loadUsersAndMosques();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  // ==================== MODAL EDIT MASJID & AKUN USER ====================
  const mosqueEditModal = document.getElementById('mosque-edit-modal');
  let editingMosqueId = null;

  function renderModalMosqueUsers(users) {
    const tbody = document.getElementById('em-users-tbody');
    if (!users || !users.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Belum ada akun pengguna di masjid ini.</td></tr>';
      return;
    }

    const currentUser = JSM.getUser();
    const isSuper = currentUser?.role === 'super_admin';

    tbody.innerHTML = users
      .map(
        (u) => `
        <tr data-emu-row="${u.id}">
          <td><input type="text" class="table-input" data-emu-field="username" value="${JSM.escapeHtml(u.username)}" /></td>
          <td><input type="text" class="table-input" data-emu-field="full_name" value="${JSM.escapeHtml(u.full_name || '')}" /></td>
          <td>
            <select class="table-input" data-emu-field="role">
              <option value="tv_display" ${u.role === 'tv_display' ? 'selected' : ''}>tv_display</option>
              <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
              ${isSuper || u.role === 'super_admin' ? `<option value="super_admin" ${u.role === 'super_admin' ? 'selected' : ''}>super_admin</option>` : ''}
            </select>
          </td>
          <td><input type="password" class="table-input" data-emu-field="password" placeholder="Password baru (min 6)" autocomplete="new-password" /></td>
          <td>
            <label class="checkbox-inline" style="font-size:12px;">
              <input type="checkbox" data-emu-field="is_active" ${u.is_active ? 'checked' : ''} /> Aktif
            </label>
          </td>
          <td>
            <div class="inline-actions">
              <button type="button" class="btn btn-primary btn-sm" data-emu-save="${u.id}">Simpan</button>
              <button type="button" class="btn btn-danger btn-sm" data-emu-del="${u.id}">Hapus</button>
            </div>
          </td>
        </tr>`
      )
      .join('');
  }

  async function openMosqueEditModal(mosqueId) {
    try {
      const data = await JSM.apiFetch(`/api/mosque/${mosqueId}`);
      const m = data.mosque;
      editingMosqueId = m.id;

      document.getElementById('em-id').value = m.id;
      document.getElementById('em-header-name').textContent = m.name;
      document.getElementById('em-name').value = m.name || '';
      document.getElementById('em-code').value = m.code || '';
      document.getElementById('em-org').value = m.organization || '';
      document.getElementById('em-city').value = m.city || '';
      document.getElementById('em-address').value = m.address || '';
      document.getElementById('em-lat').value = m.latitude;
      document.getElementById('em-lng').value = m.longitude;

      const tzSel = document.getElementById('em-tz');
      if (!Array.from(tzSel.options).some((o) => o.value === m.timezone)) {
        tzSel.innerHTML += `<option value="${JSM.escapeHtml(m.timezone)}">${JSM.escapeHtml(m.timezone)}</option>`;
      }
      tzSel.value = m.timezone || 'Asia/Jakarta';

      const methodSel = document.getElementById('em-method');
      if (!Array.from(methodSel.options).some((o) => o.value === m.calculation_method)) {
        methodSel.innerHTML += `<option value="${JSM.escapeHtml(m.calculation_method)}">${JSM.escapeHtml(m.calculation_method)}</option>`;
      }
      methodSel.value = m.calculation_method || 'KEMENAG';

      document.getElementById('em-pin').value = '';
      document.getElementById('em-show-audio-panel').value = String(m.show_audio_panel === 0 ? 0 : 1);
      document.getElementById('em-active').checked = Boolean(m.is_active);

      renderModalMosqueUsers(data.users || []);
      mosqueEditModal.hidden = false;
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  }

  document.getElementById('mosques-tbody').addEventListener('click', (e) => {
    const editId = e.target.dataset?.mosqueEdit;
    if (editId) openMosqueEditModal(editId);
  });

  document.getElementById('btn-em-close').addEventListener('click', () => {
    mosqueEditModal.hidden = true;
    editingMosqueId = null;
  });

  document.getElementById('mosque-edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('em-id').value;
    if (!id) return;

    try {
      const res = await JSM.apiFetch(`/api/mosque/${id}`, {
        method: 'PUT',
        body: {
          name: document.getElementById('em-name').value.trim(),
          code: document.getElementById('em-code').value.trim(),
          organization: document.getElementById('em-org').value.trim(),
          city: document.getElementById('em-city').value.trim(),
          address: document.getElementById('em-address').value.trim(),
          latitude: Number(document.getElementById('em-lat').value),
          longitude: Number(document.getElementById('em-lng').value),
          timezone: document.getElementById('em-tz').value,
          calculation_method: document.getElementById('em-method').value,
          show_audio_panel: Number(document.getElementById('em-show-audio-panel').value),
          is_active: document.getElementById('em-active').checked ? 1 : 0,
          new_admin_pin: document.getElementById('em-pin').value.trim() || undefined
        }
      });
      document.getElementById('em-pin').value = '';
      document.getElementById('em-header-name').textContent = res.mosque?.name || document.getElementById('em-name').value;
      JSM.showToast(res.message, 'success');
      loadUsersAndMosques();
      // Jika yang diedit adalah masjid yang sedang aktif login, segarkan form profil juga
      const currentUser = JSM.getUser();
      if (Number(currentUser?.mosque_id) === Number(id)) {
        loadSettings();
      }
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  document.getElementById('em-users-tbody').addEventListener('click', async (e) => {
    const saveUid = e.target.dataset?.emuSave;
    const delUid = e.target.dataset?.emuDel;
    if (!editingMosqueId) return;

    if (saveUid) {
      const row = e.target.closest('tr[data-emu-row]');
      if (!row) return;
      const username = row.querySelector('[data-emu-field="username"]').value.trim();
      const full_name = row.querySelector('[data-emu-field="full_name"]').value.trim();
      const role = row.querySelector('[data-emu-field="role"]').value;
      const passwordInput = row.querySelector('[data-emu-field="password"]');
      const password = passwordInput.value;
      const is_active = row.querySelector('[data-emu-field="is_active"]').checked ? 1 : 0;

      try {
        const res = await JSM.apiFetch(`/api/mosque/${editingMosqueId}/users/${saveUid}`, {
          method: 'PUT',
          body: {
            username,
            full_name,
            role,
            is_active,
            password: password || undefined
          }
        });
        passwordInput.value = '';
        JSM.showToast(res.message, 'success');
        loadUsersAndMosques();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }

    if (delUid && confirm('Hapus akun pengguna ini dari masjid tersebut?')) {
      try {
        const res = await JSM.apiFetch(`/api/mosque/${editingMosqueId}/users/${delUid}`, {
          method: 'DELETE'
        });
        JSM.showToast(res.message, 'success');
        openMosqueEditModal(editingMosqueId);
        loadUsersAndMosques();
      } catch (err) {
        JSM.showToast(err.message, 'error');
      }
    }
  });

  document.getElementById('em-add-user-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editingMosqueId) return;
    try {
      const res = await JSM.apiFetch(`/api/mosque/${editingMosqueId}/users`, {
        method: 'POST',
        body: {
          username: document.getElementById('emu-username').value.trim(),
          full_name: document.getElementById('emu-fullname').value.trim(),
          password: document.getElementById('emu-password').value,
          role: document.getElementById('emu-role').value
        }
      });
      JSM.showToast(res.message, 'success');
      e.target.reset();
      openMosqueEditModal(editingMosqueId);
      loadUsersAndMosques();
    } catch (err) {
      JSM.showToast(err.message, 'error');
    }
  });

  // Inisialisasi awal
  loadSettings().then(() => loadMonthlySchedule());
})();
