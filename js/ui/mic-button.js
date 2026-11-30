import { voiceSupported } from '../voice/recognizer.js';
import { createNoiseGuard, PROMPTS } from '../voice/noise-guard.js';
import { escapeHtml } from '../domain/invoice-render.js';

/**
 * Mount the fixed central mic dock above the bottom tab bar with animated soundwave
 * and a collapsible "Type instead / टाइप करें" drawer (expanded by default if voice is unsupported).
 * @param {HTMLElement} rootEl
 * @param {object} store
 * @param {{ recognizer: object, speaker?: object, onTranscript?: (text: string, meta: object) => void, placeholder?: string, examples?: string[], micLabel?: string }} ctx
 * @returns {() => void}
 */
export function mount(rootEl, store, ctx = {}) {
  if (!rootEl) return () => {};
  const guard = createNoiseGuard();
  let listening = false;
  let interim = '';
  let lastError = null;
  let draftTyped = '';
  let drawerOpen = !voiceSupported;

  function render() {
    const lang = store.get().lang || 'hi';
    const placeholder = ctx.placeholder || 'Type ya mic dabayein (e.g. "2 kilo paneer do")';
    const examples = ctx.examples || [];
    const micLabel = listening ? 'Sun raha hoon...' : (ctx.micLabel || 'Boliye / Speak');

    rootEl.className = 'mic-dock-shell';
    rootEl.innerHTML = `
      <div class="mic-dock-inner">
        ${(drawerOpen || interim || lastError) ? `
          <section class="mic-dock-drawer" aria-label="Typed input and voice feedback">
            ${interim ? `<div class="interim-box" aria-live="polite"><strong>Suna:</strong> ${escapeHtml(interim)}</div>` : ''}

            ${lastError ? `
              <div class="voice-alert ${lastError.suggestFallback ? 'is-strong' : ''}" role="alert">
                <span>${escapeHtml(lastError.message)}</span>
                ${lastError.partialText ? `<button type="button" class="btn-mini use-partial-btn">Use "${escapeHtml(lastError.partialText)}"</button>` : ''}
              </div>
            ` : ''}

            ${drawerOpen ? `
              <form class="typed-form" autocomplete="off">
                <label class="sr-only" for="mm-typed-input">Type command</label>
                <input
                  id="mm-typed-input"
                  class="typed-input"
                  type="text"
                  value="${escapeHtml(draftTyped)}"
                  placeholder="${escapeHtml(placeholder)}"
                />
                <button type="submit" class="btn btn-primary">Parse / Add</button>
              </form>
              ${examples.length ? `
                <div class="example-chips" aria-label="Sample inputs">
                  <span class="chip-label">Try:</span>
                  ${examples.map(ex => `<button type="button" class="chip-btn" data-sample="${escapeHtml(ex)}">${escapeHtml(ex)}</button>`).join('')}
                </div>
              ` : ''}
            ` : ''}
          </section>
        ` : ''}

        <div class="mic-dock-bar">
          <button
            type="button"
            class="mic-btn ${listening ? 'is-listening' : ''}"
            aria-pressed="${listening}"
            ${voiceSupported ? '' : 'title="Browser voice unavailable — use Type instead"'}
          >
            <span class="soundwave" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
            <span class="mic-label">${escapeHtml(micLabel)}</span>
          </button>

          <button
            type="button"
            class="type-toggle-btn"
            aria-expanded="${drawerOpen}"
          >
            ${drawerOpen ? '✕ Hide Type' : '⌨ Type instead / टाइप करें'}
          </button>
        </div>
      </div>
    `;

    const micBtn = rootEl.querySelector('.mic-btn');
    const toggleBtn = rootEl.querySelector('.type-toggle-btn');
    const form = rootEl.querySelector('.typed-form');
    const input = rootEl.querySelector('#mm-typed-input');

    toggleBtn?.addEventListener('click', () => {
      drawerOpen = !drawerOpen;
      render();
      if (drawerOpen) rootEl.querySelector('#mm-typed-input')?.focus();
    });

    input?.addEventListener('input', e => {
      draftTyped = e.target.value;
    });

    micBtn?.addEventListener('click', async () => {
      if (!ctx.recognizer) return;
      if (listening) {
        ctx.recognizer.stop?.();
        return;
      }
      if (!voiceSupported) {
        lastError = guard.recordError('UNSUPPORTED', { lang });
        drawerOpen = true;
        render();
        rootEl.querySelector('#mm-typed-input')?.focus();
        return;
      }

      listening = true;
      interim = '';
      lastError = null;
      ctx.recognizer.setLang?.(lang === 'auto' ? 'hi' : lang);
      render();

      const res = await ctx.recognizer.listen();
      listening = false;
      interim = '';

      if (res?.error) {
        lastError = guard.recordError(res.error, { lang, text: res.text });
        if (lastError.switchToTyped || lastError.suggestFallback) {
          drawerOpen = true;
        }
        const fallbackHi = PROMPTS.hi[res.error] || PROMPTS.hi.ERROR;
        ctx.speaker?.speak?.(lastError.message, lang === 'auto' ? 'hi' : lang, fallbackHi);
        render();
        if (drawerOpen) rootEl.querySelector('#mm-typed-input')?.focus();
        return;
      }

      guard.reset();
      lastError = null;
      draftTyped = res.text || '';
      render();
      if (res.text) {
        await ctx.onTranscript?.(res.text, { source: 'voice', confidence: res.confidence, lang: res.lang });
      }
    });

    form?.addEventListener('submit', async e => {
      e.preventDefault();
      const val = (input?.value || '').trim();
      if (!val) return;
      draftTyped = '';
      lastError = null;
      render();
      await ctx.onTranscript?.(val, { source: 'typed', confidence: 1, lang });
    });

    rootEl.querySelector('.use-partial-btn')?.addEventListener('click', async () => {
      const txt = lastError?.partialText;
      if (!txt) return;
      lastError = null;
      draftTyped = '';
      render();
      await ctx.onTranscript?.(txt, { source: 'voice-lowconf', confidence: 0.5, lang });
    });

    rootEl.querySelectorAll('.chip-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const sample = btn.getAttribute('data-sample');
        if (!sample) return;
        draftTyped = '';
        lastError = null;
        render();
        await ctx.onTranscript?.(sample, { source: 'sample', confidence: 1, lang });
      });
    });
  }

  render();
  return store.subscribe(render);
}
