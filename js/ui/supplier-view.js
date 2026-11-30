import { buildClaimMessage } from '../domain/claims.js';
import { escapeHtml } from '../domain/invoice-render.js';

/**
 * Mount the simulated supplier portal view where the supplier can Accept or Dispute claims
 * via voice ("haan manzoor" / "galat") or one-tap buttons.
 * @param {HTMLElement} rootEl
 * @param {object} store
 * @param {object} ctx
 * @returns {() => void}
 */
export function mount(rootEl, store, ctx = {}) {
  if (!rootEl) return () => {};

  function render() {
    const claims = store.get().claims || [];
    const items = ctx.items || [];

    if (!claims.length) {
      rootEl.innerHTML = `<div class="empty-card">Abhi koi claim bheja nahi gaya hai. Delivery shortage par Claims page se claim bhejein.</div>`;
      return;
    }

    rootEl.innerHTML = `
      <div class="supplier-list">
        ${claims.map(c => `
          <article class="claim-card">
            <div class="card-head">
              <div>
                <strong>${escapeHtml(c.id)}</strong> (${escapeHtml(c.orderId)}) — ${escapeHtml(c.supplier || 'Supplier')}
              </div>
              <span class="status-chip status-${escapeHtml(c.status.toLowerCase())}">
                ${c.status === 'Accepted' ? '✓' : (c.status === 'Disputed' ? '✕' : '📨')} ${escapeHtml(c.status)}
              </span>
            </div>
            <pre class="claim-preview">${escapeHtml(buildClaimMessage(c, items))}</pre>
            <div class="sheet-actions">
              <button type="button" class="btn btn-confirm ack-accept" data-id="${escapeHtml(c.id)}">Accept / Manzoor</button>
              <button type="button" class="btn btn-danger ack-dispute" data-id="${escapeHtml(c.id)}">Dispute / Galat</button>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    rootEl.querySelectorAll('.ack-accept').forEach(btn => {
      btn.addEventListener('click', () => {
        store.dispatch({ type: 'CLAIM_ACK', payload: { claimId: btn.dataset.id, status: 'Accepted' } });
        ctx.onAck?.(btn.dataset.id, 'Accepted');
      });
    });
    rootEl.querySelectorAll('.ack-dispute').forEach(btn => {
      btn.addEventListener('click', () => {
        store.dispatch({ type: 'CLAIM_ACK', payload: { claimId: btn.dataset.id, status: 'Disputed' } });
        ctx.onAck?.(btn.dataset.id, 'Disputed');
      });
    });
  }

  render();
  return store.subscribe(render);
}
