import { bootPage } from './shared.js';
import { buildClaimMessage, whatsappClaimUrl } from './domain/claims.js';
import { renderClaimHtml, openPrintWindow, escapeHtml } from './domain/invoice-render.js';
import { mount as mountConfirm } from './ui/confirm-sheet.js';

const ctx = await bootPage('claims');
const { store, items, speaker, toast } = ctx;

let pendingOrderForClaim = null;

function renderClaimsPage() {
  const el = document.getElementById('claims-mount');
  if (!el) return;
  const state = store.get();
  const partialOrders = (state.orders || []).filter(o => o.status === 'Partial' && !state.claims.some(c => c.orderId === o.id));
  const claims = state.claims || [];

  el.innerHTML = `
    <section class="section-block">
      <h2>Partial Orders Ready for Claim / कमी वाले ऑर्डर</h2>
      ${partialOrders.length === 0 ? `
        <div class="empty-card">Koi naya Partial order nahi hai. Delivery page par shortage/damage record karne ke baad yahan dikhega.</div>
      ` : partialOrders.map(o => `
        <article class="list-card">
          <div class="card-head">
            <div><strong>${escapeHtml(o.id)}</strong> — ${escapeHtml(o.supplier)}</div>
            <span class="status-chip status-partial">⚠ Partial</span>
          </div>
          <div class="sheet-actions">
            <button type="button" class="btn btn-primary create-claim-btn" data-order="${escapeHtml(o.id)}">Create & Send Claim Note</button>
          </div>
        </article>
      `).join('')}
    </section>

    <section class="section-block">
      <h2>Sent Claims / भेजे गए क्लेम</h2>
      ${claims.length === 0 ? `
        <div class="empty-card">Abhi koi claim send nahi hua hai.</div>
      ` : claims.map(c => {
        const msg = buildClaimMessage(c, items);
        const waUrl = whatsappClaimUrl(c, items);
        return `
          <article class="claim-card">
            <div class="card-head">
              <div><strong>${escapeHtml(c.id)}</strong> (${escapeHtml(c.orderId)}) — ${escapeHtml(c.supplier)}</div>
              <span class="status-chip status-${escapeHtml(c.status.toLowerCase())}">
                ${c.status === 'Accepted' ? '✓' : (c.status === 'Disputed' ? '✕' : '📨')} ${escapeHtml(c.status)}
              </span>
            </div>
            <pre class="claim-preview">${escapeHtml(msg)}</pre>
            <div class="sheet-actions">
              <a class="btn btn-confirm" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer">Send via WhatsApp</a>
              <button type="button" class="btn btn-secondary print-claim-btn" data-claim="${escapeHtml(c.id)}">Print Claim Note</button>
              <a class="btn btn-secondary" href="/pages/supplier.html">Open Supplier Tab →</a>
            </div>
          </article>
        `;
      }).join('')}
    </section>
  `;

  el.querySelectorAll('.create-claim-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      pendingOrderForClaim = state.orders.find(o => o.id === btn.dataset.order) || null;
      if (pendingOrderForClaim) {
        speaker.speak(`${pendingOrderForClaim.supplier} ko claim note bhejein?`, store.get().lang === 'en' ? 'en' : 'hi');
        store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
      }
    });
  });

  el.querySelectorAll('.print-claim-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = claims.find(x => x.id === btn.dataset.claim);
      if (c) openPrintWindow(renderClaimHtml(c, items));
    });
  });
}

mountConfirm(document.getElementById('confirm-mount'), store, {
  ...ctx,
  getSheet() {
    if (!pendingOrderForClaim) return null;
    const o = pendingOrderForClaim;
    return {
      title: `Claim Note Bhejein? (${o.id} — ${o.supplier})`,
      bodyHtml: `<p>${escapeHtml(o.supplier)} ke naam shortage/damage claim note create karein aur WhatsApp/Print ke liye taiyar karein?</p>`,
      confirmLabel: 'Confirm & Send Claim',
      readBackText: `${o.supplier} ko ${o.id} ka claim note bhejein?`,
      onConfirm() {
        store.dispatch({ type: 'CLAIM_SEND', payload: { orderId: o.id } });
        pendingOrderForClaim = null;
        toast('Claim note created', 'success');
      },
      onCancel() {
        pendingOrderForClaim = null;
        store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
      }
    };
  }
});

renderClaimsPage();
store.subscribe(renderClaimsPage);
