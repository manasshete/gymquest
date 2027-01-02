/* Web-only Vercel Web Analytics, registered before the first-party script loads.
   See https://vercel.com/docs/analytics/redacting-sensitive-data. */
(function () {
  'use strict';
  // Only the public production host and its two web entry points are measured.
  if (location.protocol !== 'https:' || location.hostname !== 'gymquest-woad.vercel.app' ||
      !['/', '/download', '/download/'].includes(location.pathname)) return;
  const disabled = () => {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return true;
    try { return localStorage.getItem('gq-analytics-opt-out') === '1'; }
    catch { return true; }
  };
  // The preference is shared across the two browser routes, not sent to Vercel.
  const toggle = document.querySelector('#analytics-opt-out');
  if (toggle) {
    const render = () => {
      toggle.textContent = disabled() ? 'Anonymous analytics: off' : 'Anonymous analytics: on';
      toggle.setAttribute('aria-pressed', String(!disabled()));
    };
    render();
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') {
      toggle.disabled = true;
      toggle.textContent = 'Analytics off (browser privacy setting)';
    }
    toggle.addEventListener('click', () => {
      try {
        if (localStorage.getItem('gq-analytics-opt-out') === '1') localStorage.removeItem('gq-analytics-opt-out');
        else localStorage.setItem('gq-analytics-opt-out', '1');
        render();
        // A reload starts or stops collection with the new preference.
        location.reload();
      } catch { render(); }
    });
  }
  if (disabled()) return;
  // Skip auth callback links; do not record their visit, even with redaction.
  if (/(?:^|[?&#])(?:access_token|refresh_token|token|code|token_hash)=/i.test(location.search + location.hash)) return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  let counted = false;
  window.va('beforeSend', (event) => {
    if (counted || disabled() || event.type !== 'pageview') return null;
    try {
      const url = new URL(event.url, location.origin);
      if (url.origin !== location.origin || !['/', '/download', '/download/'].includes(url.pathname)) return null;
      if (/(?:^|[?&#])(?:access_token|refresh_token|token|code|token_hash)=/i.test(url.search + url.hash)) return null;
      // Record only the canonical page, never search parameters, workout or chat IDs,
      // account details, health data, or app navigation fragments.
      counted = true;
      return { ...event, url: url.origin + (url.pathname === '/' ? '/' : '/download/') };
    } catch { return null; }
  });
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.appendChild(script);
})();
