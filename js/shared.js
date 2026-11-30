import { loadLexicon, loadItems } from './nlp/lexicon-loader.js';
import { buildIndex } from './nlp/item-matcher.js';
import { createStore } from './store.js';
import { createRecognizer, voiceSupported } from './voice/recognizer.js';
import { speak, stopSpeaking, hasVoiceFor } from './voice/speaker.js';
import { lexiconLangsFor } from './voice/lang-detect.js';
import { loadPriceOverrides, loadCustomItems, mergeCatalogPrices, loadShopName } from './domain/catalog.js';
import { mount as mountLangPicker, FALLBACK_LANGUAGE_STATUS } from './ui/language-picker.js';
import { mount as mountToast, showToast, showSahiStamp } from './ui/toast.js';
import { escapeHtml } from './domain/invoice-render.js';

const THEME_KEY = 'maalmila:theme:v1';

const TAB_ITEMS = [
  {
    id: 'order', href: '/pages/order.html', label: 'Order',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>'
  },
  {
    id: 'delivery', href: '/pages/delivery.html', label: 'Delivery',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="17.5" cy="18.5" r="1.5"/></svg>'
  },
  {
    id: 'claims', href: '/pages/claims.html', label: 'Claims',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>'
  },
  {
    id: 'bill', href: '/pages/bill.html', label: 'Bol-Bill',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>'
  },
  {
    id: 'settings', href: '/pages/settings.html', label: 'Settings',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1z"/></svg>'
  }
];

let langStatusCache = null;

/**
 * Load `data/language-status.json` as the single source of truth for language labels & status.
 * @returns {Promise<Array<object>>}
 */
export async function loadLanguageStatus() {
  if (langStatusCache) return langStatusCache;
  try {
    const r = await fetch('/data/language-status.json');
    if (!r.ok) throw new Error(r.status);
    langStatusCache = await r.json();
    return langStatusCache;
  } catch {
    return FALLBACK_LANGUAGE_STATUS;
  }
}

function getEffectiveTheme() {
  const saved = globalThis.localStorage?.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
  if (theme === 'dark' || theme === 'light') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    btn.textContent = theme === 'dark' ? '☀ Day' : '☾ Night';
    btn.setAttribute('aria-pressed', String(theme === 'dark'));
  }
}

/**
 * Re-render the sticky signboard shop name without reloading the page.
 */
export function updateSignboardShopName() {
  const el = document.getElementById('signboard-shop-name');
  if (el) el.textContent = loadShopName(globalThis.localStorage);
}

function renderShell(activePage) {
  const savedTheme = globalThis.localStorage?.getItem(THEME_KEY);
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  const header = document.getElementById('app-header');
  const shopName = loadShopName(globalThis.localStorage);
  const effTheme = getEffectiveTheme();

  if (header) {
    header.innerHTML = `
      <div class="app-topbar">
        <div class="signboard-brand">
          <a class="brand-mark" href="/index.html">
            <span id="signboard-shop-name" class="shop-sign-title">${escapeHtml(shopName)}</span>
            <span class="brand-sub">MaalMila: order, receive, bill, all by voice</span>
          </a>
        </div>
        <div class="header-controls">
          <span class="signboard-status-pill">
            ${voiceSupported ? '🎙 voice ready' : '⌨ typed mode'}
          </span>
          <div id="lang-picker-mount"></div>
          <button type="button" id="theme-toggle-btn" class="theme-toggle" aria-label="Toggle Day or Night mode" aria-pressed="${effTheme === 'dark'}">
            ${effTheme === 'dark' ? '☀ Day' : '☾ Night'}
          </button>
        </div>
      </div>
    `;

    header.querySelector('#theme-toggle-btn')?.addEventListener('click', () => {
      const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
      try { globalThis.localStorage?.setItem(THEME_KEY, next); } catch {}
      applyTheme(next);
    });
  }

  if (!document.getElementById('mic-mount')) {
    document.body.dataset.noMic = 'true';
  }

  let tabbar = document.getElementById('bottom-tabbar');
  if (!tabbar) {
    tabbar = document.createElement('nav');
    tabbar.id = 'bottom-tabbar';
    tabbar.className = 'bottom-tabbar';
    tabbar.setAttribute('aria-label', 'Primary navigation');
    document.body.appendChild(tabbar);
  }

  tabbar.innerHTML = TAB_ITEMS.map(n => {
    const active = n.id === activePage || (activePage === 'supplier' && n.id === 'claims');
    return `
      <a class="tab-item ${active ? 'is-active' : ''}" href="${n.href}" ${active ? 'aria-current="page"' : ''}>
        ${n.icon}
        <span>${escapeHtml(n.label)}</span>
      </a>
    `;
  }).join('');

  let toastEl = document.getElementById('toast-mount');
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.id = 'toast-mount';
    document.body.appendChild(toastEl);
  }
  return toastEl;
}

/**
 * Boot a MaalMila application page: load catalog, language status, and lexicon;
 * create store/recognizer/speaker; render signboard header, bottom tab bar, language picker, and toast.
 * @param {string} activePage
 * @returns {Promise<object>}
 */
export async function bootPage(activePage) {
  const toastEl = renderShell(activePage);
  const [rawItems, languageStatus] = await Promise.all([
    loadItems('/lexicon/'),
    loadLanguageStatus()
  ]);

  const items = mergeCatalogPrices(
    rawItems,
    loadPriceOverrides(globalThis.localStorage),
    loadCustomItems(globalThis.localStorage)
  );
  const store = createStore(globalThis.localStorage, items);

  const initialLang = store.get().lang || 'hi';
  const lex = await loadLexicon(lexiconLangsFor(initialLang), '/lexicon/');
  const index = buildIndex(items);

  const recognizer = createRecognizer({
    lang: initialLang === 'auto' ? 'hi' : initialLang,
    minConfidence: 0.6
  });
  const speaker = { speak, stop: stopSpeaking, hasVoiceFor };

  const ctx = {
    store,
    lex,
    index,
    items,
    languageStatus,
    recognizer,
    speaker,
    toast: showToast,
    showSahiStamp,
    async resolveLex(transcript = '') {
      const curLang = store.get().lang || 'hi';
      const langs = lexiconLangsFor(curLang, transcript);
      ctx.lex = await loadLexicon(langs, '/lexicon/');
      return ctx.lex;
    },
    refreshItems() {
      const updated = mergeCatalogPrices(
        rawItems,
        loadPriceOverrides(globalThis.localStorage),
        loadCustomItems(globalThis.localStorage)
      );
      items.splice(0, items.length, ...updated);
      const rebuilt = buildIndex(items);
      index.map = rebuilt.map;
      index.max = rebuilt.max;
      return items;
    }
  };

  mountToast(toastEl, store, ctx);
  mountLangPicker(document.getElementById('lang-picker-mount'), store, {
    recognizer,
    languageStatus,
    async onLangChange(nextLang) {
      ctx.lex = await loadLexicon(lexiconLangsFor(nextLang), '/lexicon/');
      showToast(`Language: ${nextLang.toUpperCase()}`, 'info');
    }
  });

  return ctx;
}
