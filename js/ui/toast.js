let activeHost = null;
let hideTimer = null;

/**
 * Show a temporary accessible status toast in the mounted toast host.
 * @param {string} message
 * @param {'info' | 'success' | 'warn' | 'error'} [tone='info']
 */
export function showToast(message, tone = 'info') {
  if (!activeHost) return;
  clearTimeout(hideTimer);
  activeHost.innerHTML = '';
  const pill = document.createElement('div');
  pill.className = `toast-pill toast-${tone}`;
  pill.textContent = message;
  activeHost.appendChild(pill);
  activeHost.hidden = false;
  hideTimer = setTimeout(() => {
    if (activeHost) activeHost.hidden = true;
  }, 4200);
}

/**
 * Display a brief "SAHI HAI ✓" confirmation stamp overlay (respects reduced motion via CSS).
 * @param {string} [label='SAHI HAI ✓']
 */
export function showSahiStamp(label = 'SAHI HAI ✓') {
  if (!globalThis.document?.body) return;
  const el = document.createElement('div');
  el.className = 'sahi-stamp';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = label;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

/**
 * Mount the aria-live toast status region.
 * @param {HTMLElement} rootEl
 * @param {object} _store
 * @param {object} _ctx
 * @returns {() => void}
 */
export function mount(rootEl, _store, _ctx) {
  if (!rootEl) return () => {};
  rootEl.setAttribute('role', 'status');
  rootEl.setAttribute('aria-live', 'polite');
  rootEl.className = 'toast-host';
  rootEl.hidden = true;
  activeHost = rootEl;
  return () => {
    if (activeHost === rootEl) activeHost = null;
    clearTimeout(hideTimer);
  };
}
