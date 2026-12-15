(function () {
  const mosqueSelect = document.getElementById('mosque-select');
  const mosqueMeta = document.getElementById('mosque-meta');
  const form = document.getElementById('login-form');
  const errorBox = document.getElementById('login-error');
  const loginBtn = document.getElementById('login-btn');
  const togglePwBtn = document.getElementById('toggle-password');
  const passwordInput = document.getElementById('password');

  let mosquesList = [];

  togglePwBtn.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    togglePwBtn.textContent = isPassword ? '🙈' : '👁';
  });

  function updateMosqueMeta() {
    const selected = mosquesList.find((m) => String(m.id) === String(mosqueSelect.value));
    const photoEl = document.getElementById('login-mosque-photo');
    const svgEl = document.getElementById('login-default-svg');
    const publicLink = document.getElementById('btn-public-link');

    if (selected) {
      mosqueMeta.textContent = `Lokasi: ${selected.city} • Zona Waktu: ${selected.timezone}`;
      if (publicLink) publicLink.href = `/public?mosque=${encodeURIComponent(selected.id)}`;
      if (selected.photo_path) {
        photoEl.src = selected.photo_path;
        photoEl.hidden = false;
        svgEl.style.display = 'none';
      } else {
        photoEl.removeAttribute('src');
        photoEl.hidden = true;
        svgEl.style.display = '';
      }
    } else {
      mosqueMeta.textContent = '';
      photoEl.hidden = true;
      svgEl.style.display = '';
    }
  }

  mosqueSelect.addEventListener('change', updateMosqueMeta);

  async function loadMosques() {
    try {
      const data = await JSM.apiFetch('/api/auth/mosques', { skipAuthRedirect: true });
      mosquesList = data.mosques || [];
      if (!mosquesList.length) {
        mosqueSelect.innerHTML = '<option value="">Belum ada masjid terdaftar di database</option>';
        return;
      }

      mosqueSelect.innerHTML = mosquesList
        .map((m) => {
          const label = m.organization ? `${m.name} — ${m.organization}` : m.name;
          return `<option value="${m.id}">${JSM.escapeHtml(label)} (${JSM.escapeHtml(m.city)})</option>`;
        })
        .join('');

      updateMosqueMeta();
    } catch (err) {
      mosqueSelect.innerHTML = '<option value="">Gagal memuat daftar masjid (cek koneksi MySQL)</option>';
      errorBox.textContent = err.message || 'Gagal menghubungi server API.';
      errorBox.hidden = false;
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.hidden = true;
    loginBtn.disabled = true;
    loginBtn.textContent = 'Memproses login...';

    try {
      const mosque_id = Number(mosqueSelect.value);
      const username = document.getElementById('username').value.trim();
      const password = passwordInput.value;
      const targetMode = document.querySelector('input[name="target_mode"]:checked')?.value || 'tv';

      const data = await JSM.apiFetch('/api/auth/login', {
        method: 'POST',
        body: { mosque_id, username, password },
        skipAuthRedirect: true
      });

      JSM.setSession(data);

      if (targetMode === 'admin') {
        if (data.user.role === 'admin' || data.user.role === 'super_admin') {
          window.location.href = '/admin';
        } else {
          // Akun tv_display diarahkan ke layar TV (panel pengaturan tetap bisa dibuka via PIN di TV)
          window.location.href = '/tv';
        }
      } else {
        window.location.href = '/tv';
      }
    } catch (err) {
      errorBox.textContent = err.message || 'Login gagal. Periksa masjid, username, dan password.';
      errorBox.hidden = false;
      loginBtn.disabled = false;
      loginBtn.textContent = 'Masuk ke Sistem';
    }
  });

  loadMosques();
})();
