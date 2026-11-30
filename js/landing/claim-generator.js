import { loadLexicon, loadItems } from '../nlp/lexicon-loader.js';
import { buildIndex } from '../nlp/item-matcher.js';
import { parseReceipt } from '../nlp/parse-receipt.js';
import { fillOk, reconcile, claimLines } from '../domain/reconcile.js';
import { buildClaimMessage, whatsappClaimUrl } from '../domain/claims.js';

/**
 * Interactive live claim-note generator on the landing page.
 * Runs the real MaalMila receipt parser + reconciler + WhatsApp link builder.
 */
export async function initClaimGenerator() {
  const form = document.getElementById('landing-claim-form');
  const input = document.getElementById('landing-claim-input');
  const outEl = document.getElementById('landing-claim-output');
  const waEl = document.getElementById('landing-claim-wa');
  if (!form || !input || !outEl || !waEl) return;

  const sampleOrder = [
    { itemId: 'cooking_oil', rawName: 'tel', qty: 20, unit: 'packet' },
    { itemId: 'rice', rawName: 'chawal', qty: 10, unit: 'bag' },
    { itemId: 'soap', rawName: 'sabun', qty: 15, unit: 'box' }
  ];

  let lex, index, items;
  try {
    [lex, items] = await Promise.all([loadLexicon(['hi', 'en'], '/lexicon/'), loadItems('/lexicon/')]);
    index = buildIndex(items);
  } catch {
    return;
  }

  function run(text) {
    const parsed = parseReceipt(text, { lex, index, orderLines: sampleOrder });
    const receipt = parsed.allOk ? fillOk(sampleOrder, parsed.lines) : parsed.lines;
    const rec = reconcile(sampleOrder, receipt);
    const lines = claimLines(rec.lines);
    if (!lines.length) {
      outEl.textContent = 'Sabhi items poore aaye hain — koi shortage/damage claim nahi bana.';
      waEl.setAttribute('href', '#');
      waEl.setAttribute('aria-disabled', 'true');
      return;
    }
    const claim = {
      id: 'CL-DEMO',
      orderId: 'PO-1',
      supplier: 'Sharma Traders',
      status: 'Draft',
      lines
    };
    outEl.textContent = buildClaimMessage(claim, items);
    waEl.setAttribute('href', whatsappClaimUrl(claim, items));
    waEl.removeAttribute('aria-disabled');
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    run(input.value || '');
  });

  document.querySelectorAll('.landing-claim-sample').forEach(btn => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.sample || '';
      run(input.value);
    });
  });

  run(input.value || 'tel 18 aaye ek packet damaged baaki sab theek');
}

initClaimGenerator();
