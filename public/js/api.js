/**
 * Helper API & Manajemen Sesi JWT (Frontend Shared Module)
 */
const STORAGE_TOKEN_KEY = 'jsm_auth_token';
const STORAGE_USER_KEY = 'jsm_auth_user';
const STORAGE_MOSQUE_KEY = 'jsm_auth_mosque';

window.JSM = {
  getToken() {
    return localStorage.getItem(STORAGE_TOKEN_KEY) || '';
  },

  setSession({ token, user, mosque }) {
    if (token) localStorage.setItem(STORAGE_TOKEN_KEY, token);
    if (user) localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
    if (mosque) localStorage.setItem(STORAGE_MOSQUE_KEY, JSON.stringify(mosque));
  },

  updateToken(token) {
    if (token) localStorage.setItem(STORAGE_TOKEN_KEY, token);
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_USER_KEY) || 'null');
    } catch {
      return null;
    }
  },

  getMosque() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_MOSQUE_KEY) || 'null');
    } catch {
      return null;
    }
  },

  clearSession() {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    localStorage.removeItem(STORAGE_MOSQUE_KEY);
  },

  logout() {
    this.clearSession();
    window.location.href = '/login';
  },

  async apiFetch(url, options = {}) {
    const token = this.getToken();
    const headers = new Headers(options.headers || {});
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const isFormData = options.body instanceof FormData;
    if (!isFormData && options.body && typeof options.body === 'object' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
      options = { ...options, body: JSON.stringify(options.body) };
    }

    const res = await fetch(url, { ...options, headers });
    let data = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      data = { message: text };
    }

    if (res.status === 401 && !options.skipAuthRedirect) {
      this.clearSession();
      if (!window.location.pathname.includes('login')) {
        window.location.href = '/login';
      }
    }

    if (!res.ok) {
      const err = new Error(data?.message || `Permintaan gagal (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  },

  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  formatShortTime(timeStr) {
    if (!timeStr) return '--:--';
    return String(timeStr).slice(0, 5);
  },

  setFavicon(photoUrl) {
    const href = photoUrl || '/favicon.svg';
    let link = document.getElementById('app-favicon') || document.querySelector('link[rel~="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.id = 'app-favicon';
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    if (href.endsWith('.svg')) {
      link.type = 'image/svg+xml';
    } else if (href.endsWith('.png')) {
      link.type = 'image/png';
    } else if (href.endsWith('.webp')) {
      link.type = 'image/webp';
    } else {
      link.type = 'image/jpeg';
    }
    link.href = href;
  },

  showToast(message, type = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3800);
  }
};
