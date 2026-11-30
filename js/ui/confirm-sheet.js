import { escapeHtml } from '../domain/invoice-render.js';
import { formatWarning } from '../errors.js';
import { confirm } from '../voice/confirm-loop.js';
import { showSahiStamp } from './toast.js';

/**
 * Mount a confirmation sheet showing parsed summary, ambiguity/warning prompts,
 * read-back voice loop, and explicit Confirm / Cancel actions.
 * @param {HTMLElement} rootEl
 * @param {object} store
 * @param {object} ctx
 * @returns {() => void}
 */
export function mount(rootEl, store, ctx = {}) {
  if (!rootEl) return () => {};
  let voiceConfirmBusy = false;

  function render() {
    const sheet = ctx.getSheet?.();
    if (!sheet) {
      rootEl.innerHTML = '';
      rootEl.hidden = true;
      return;
    }

    rootEl.hidden = false;
    const lang = store.get().lang || 'hi';
    const warnings = sheet.warnings || [];

    rootEl.innerHTML = `
      <div class="confirm-sheet" role="region" aria-label="Read back and confirm">
        <div class="sheet-head">
          <h3>${escapeHtml(sheet.title || 'Check & Confirm / जांचें और पक्का करें')}</h3>
          ${sheet.readBackText ? `<button type="button" class="btn btn-secondary readback-btn">Read Back / सुनें</button>` : ''}
        </div>

        ${warnings.length ? `
          <ul class="warn-list">
            ${warnings.map(w => `<li>${escapeHtml(formatWarning(w, lang))}</li>`).join('')}
          </ul>
        ` : ''}

        <div class="sheet-body">${sheet.bodyHtml || ''}</div>

        <div class="sheet-actions">
          <button type="button" class="btn btn-confirm" id="mm-confirm-yes" ${sheet.canConfirm === false ? 'disabled' : ''}>
            ${escapeHtml(sheet.confirmLabel || 'Haan, Save Karein / Confirm')}
          </button>
          <button type="button" class="btn btn-secondary" id="mm-confirm-voice" ${voiceConfirmBusy || sheet.canConfirm === false ? 'disabled' : ''}>
            ${voiceConfirmBusy ? 'Sun raha hoon...' : 'Bolo "Haan / Nahi"'}
          </button>
          <button type="button" class="btn btn-danger" id="mm-confirm-no">
            ${escapeHtml(sheet.cancelLabel || 'Cancel / Nahi')}
          </button>
        </div>
      </div>
    `;

    sheet.bindBody?.(rootEl.querySelector('.sheet-body'));

    const yesBtn = rootEl.querySelector('#mm-confirm-yes');
    const noBtn = rootEl.querySelector('#mm-confirm-no');

    const triggerConfirm = () => {
      showSahiStamp('SAHI HAI ✓');
      sheet.onConfirm?.();
    };

    yesBtn?.addEventListener('click', triggerConfirm);
    noBtn?.addEventListener('click', () => sheet.onCancel?.());
    rootEl.querySelector('.readback-btn')?.addEventListener('click', () => {
      ctx.speaker?.speak?.(sheet.readBackText, lang === 'en' ? 'en' : 'hi');
    });

    rootEl.querySelector('#mm-confirm-voice')?.addEventListener('click', async () => {
      if (voiceConfirmBusy) return;
      voiceConfirmBusy = true;
      render();
      const decision = await confirm({
        text: sheet.readBackText || sheet.title,
        lex: ctx.lex,
        speaker: ctx.speaker,
        recognizer: ctx.recognizer,
        lang: lang === 'en' ? 'en' : 'hi',
        yesBtn: rootEl.querySelector('#mm-confirm-yes'),
        noBtn: rootEl.querySelector('#mm-confirm-no')
      });
      voiceConfirmBusy = false;
      if (decision === 'yes') triggerConfirm();
      else if (decision === 'no') sheet.onCancel?.();
      else render();
    });
  }

  render();
  const unsub = store.subscribe(render);
  return () => {
    unsub();
  };
}
