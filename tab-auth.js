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

  const returnToLogin = () => window.location.replace(loginUrl);

  // The server sends an HttpOnly, role-specific cookie after sign-in. Cookies
  // are automatically shared by same-origin pages in this browser profile.
  // A separate device/browser has no such cookie and is redirected to login.
  // Expose the validated status promise so pages that also need organizer
  // details can reuse this request instead of checking the same cookie twice.
  window.PPM_TAB_AUTH_READY = fetch('/api/auth-status', {
    method: 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {'X-PPM-Auth-Role': role}
  }).then(async response => {
    const status = await response.json().catch(() => null);
    if (!response.ok || !status || status.authenticated !== true || status.role !== role) {
      returnToLogin();
      return null;
    }
    window.PPM_TAB_AUTH = {role, sessionType: 'http-only-cookie'};
    document.getElementById('ppm-tab-auth-curtain')?.remove();
    root.style.removeProperty('visibility');
    return status;
  }).catch(() => {
    returnToLogin();
    return null;
  });
})();
