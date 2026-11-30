const THEME_KEY = 'maalmila:theme:v1';

function getEffectiveTheme() {
  const saved = globalThis.localStorage?.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyLandingTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  const btn = document.getElementById('landing-theme-toggle');
  if (btn) {
    btn.textContent = theme === 'dark' ? '☀ Day' : '☾ Night';
    btn.setAttribute('aria-pressed', String(theme === 'dark'));
  }
}

/**
 * Progressive enhancement for landing page mobile navigation toggle and Day/Night theme switch.
 */
export function initLandingNav() {
  const saved = globalThis.localStorage?.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') {
    document.documentElement.setAttribute('data-theme', saved);
  }
  applyLandingTheme(getEffectiveTheme());

  document.getElementById('landing-theme-toggle')?.addEventListener('click', () => {
    const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
    try { globalThis.localStorage?.setItem(THEME_KEY, next); } catch {}
    applyLandingTheme(next);
  });

  const toggle = document.getElementById('landing-nav-toggle');
  const menu = document.getElementById('landing-nav-menu');
  if (!toggle || !menu) return;

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    menu.classList.toggle('is-open', !open);
  });
}

initLandingNav();
