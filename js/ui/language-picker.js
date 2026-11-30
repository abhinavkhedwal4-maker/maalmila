import { escapeHtml } from '../domain/invoice-render.js';

export const FALLBACK_LANGUAGE_STATUS = [
  { code: 'hi', label: 'Hindi / Hinglish', nativeLabel: 'हिन्दी / Hinglish', locale: 'hi-IN', status: 'verified', voiceTested: true },
  { code: 'en', label: 'English (India)', nativeLabel: 'English (India)', locale: 'en-IN', status: 'verified', voiceTested: true },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', locale: 'kn-IN', status: 'beta', voiceTested: false },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', locale: 'te-IN', status: 'beta', voiceTested: false },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', locale: 'ta-IN', status: 'beta', voiceTested: false },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', locale: 'mr-IN', status: 'beta', voiceTested: false },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', locale: 'bn-IN', status: 'beta', voiceTested: false },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', locale: 'gu-IN', status: 'beta', voiceTested: false }
];

function badgeHtml(status) {
  if (status === 'verified') return '<span class="badge badge-ok" title="Tested and verified">✓ verified</span>';
  if (status === 'typed-only') return '<span class="badge badge-warn" title="Typed input only">⌨ typed-only</span>';
  return '<span class="badge badge-warn" title="Beta — needs native-speaker voice test">⚠ beta</span>';
}

/**
 * Mount the persisted language picker in `rootEl`.
 * Reads language statuses from `ctx.languageStatus` (loaded from `data/language-status.json`).
 * @param {HTMLElement} rootEl
 * @param {object} store
 * @param {{ recognizer?: { setLang: Function }, onLangChange?: Function, languageStatus?: Array<object> }} ctx
 * @returns {() => void}
 */
export function mount(rootEl, store, ctx = {}) {
  if (!rootEl) return () => {};

  function render() {
    const cur = store.get().lang || 'hi';
    const list = ctx.languageStatus?.length ? ctx.languageStatus : FALLBACK_LANGUAGE_STATUS;
    const meta = list.find(m => m.code === cur) || { code: 'auto', status: 'verified', nativeLabel: 'Auto (script)' };

    rootEl.innerHTML = `
      <div class="lang-picker-wrap">
        <label class="sr-only" for="mm-lang-select">Language / भाषा</label>
        <select id="mm-lang-select" class="lang-select" aria-label="Bhasha / Language">
          ${list.map(m => `
            <option value="${escapeHtml(m.code)}" ${m.code === cur ? 'selected' : ''}>
              ${escapeHtml(m.nativeLabel)} · ${escapeHtml(m.status)}
            </option>
          `).join('')}
          <option value="auto" ${cur === 'auto' ? 'selected' : ''}>Auto (script) · detect</option>
        </select>
        ${cur === 'auto' ? '<span class="badge badge-ok">⇄ auto</span>' : badgeHtml(meta.status)}
      </div>
    `;

    const sel = rootEl.querySelector('#mm-lang-select');
    sel?.addEventListener('change', async e => {
      const nextLang = e.target.value;
      ctx.recognizer?.setLang?.(nextLang === 'auto' ? 'hi' : nextLang);
      store.dispatch({ type: 'LANG_SET', payload: nextLang });
      await ctx.onLangChange?.(nextLang);
    });
  }

  render();
  return store.subscribe(render);
}
