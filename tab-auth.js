(() => {
  'use strict';

  const rawPath = String(window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  const path = rawPath.replace(/\.html$/i, '');
  // All Queueing devices use the same organizer authentication as Dashboard.
  const role = path === '/panel'
    ? 'panel'
    : (['/queueing'].includes(path) ? 'organizer' : '');
  if (!role) return;

  const next = `${path.replace(/^\//, '')}${window.location.search || ''}`;
  const fallback = role === 'panel' ? 'panel' : 'manage';
  const loginUrl = `/?next=${encodeURIComponent(next || fallback)}`;
  const root = document.documentElement;
  root.style.visibility = 'hidden';
  const OFFLINE_AUTH_CACHE_KEY = 'ppm:offline-organizer-auth:v1';
  const OFFLINE_AUTH_MAX_AGE = 30 * 24 * 60 * 60 * 1000;

  const returnToLogin = () => window.location.replace(loginUrl);
  const readOfflineOrganizerStatus = () => {
    try {
      const cached = JSON.parse(localStorage.getItem(OFFLINE_AUTH_CACHE_KEY) || 'null');
      const cachedAt = Number(cached?.cachedAt) || 0;
      if (cached?.authenticated === true && cached?.role === role && cached?.organizerId &&
          cachedAt > 0 && Date.now() - cachedAt <= OFFLINE_AUTH_MAX_AGE) {
        return {...cached, offline: true};
      }
    } catch (_) {}
    return null;
  };
  const clearOfflineOrganizerStatus = () => {
    try { localStorage.removeItem(OFFLINE_AUTH_CACHE_KEY); } catch (_) {}
  };
  const cacheOrganizerStatus = status => {
    if (!status || status.authenticated !== true || status.role !== role || !status.organizerId) return;
    try {
      localStorage.setItem(OFFLINE_AUTH_CACHE_KEY, JSON.stringify({
        authenticated: true, role, organizerId: String(status.organizerId),
        organizerSlug: String(status.organizerSlug || ''), username: String(status.username || ''),
        displayName: String(status.displayName || status.username || ''), cachedAt: Date.now()
      }));
    } catch (_) {}
  };

  // The server sends an HttpOnly, role-specific cookie after sign-in. Cookies
  // are automatically shared by same-origin pages in this browser profile.
  // A separate device/browser must still sign in online before it can use offline Queueing.
  // Expose the validated status promise so pages that also need organizer
  // details can reuse this request instead of checking the same cookie twice.
  function activateOfflineOrganizerStatus() {
    const offlineStatus = readOfflineOrganizerStatus();
    if (!offlineStatus) {
      returnToLogin();
      return null;
    }
    window.PPM_TAB_AUTH = {role, sessionType: 'cached-offline'};
    window.PPM_OFFLINE_AUTH = true;
    document.getElementById('ppm-tab-auth-curtain')?.remove();
    root.style.removeProperty('visibility');
    return offlineStatus;
  }

  async function checkOrganizerAuth() {
    // Do not wait for a remote request when the browser already reports offline.
    if (navigator.onLine === false) return activateOfflineOrganizerStatus();

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 1800);
    try {
      const response = await fetch('/api/auth-status', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {'X-PPM-Auth-Role': role},
        signal: controller.signal
      });
      const status = await response.json().catch(() => null);
      if (response.status >= 500) return activateOfflineOrganizerStatus();
      if (!response.ok || !status || status.authenticated !== true || status.role !== role) {
        clearOfflineOrganizerStatus();
        returnToLogin();
        return null;
      }
      cacheOrganizerStatus(status);
      window.PPM_TAB_AUTH = {role, sessionType: 'http-only-cookie'};
      document.getElementById('ppm-tab-auth-curtain')?.remove();
      root.style.removeProperty('visibility');
      return status;
    } catch (_) {
      // A stalled connection must not leave Queueing hidden indefinitely.
      return activateOfflineOrganizerStatus();
    } finally {
      window.clearTimeout(timeout);
    }
  }

  window.PPM_TAB_AUTH_READY = checkOrganizerAuth();

})();
