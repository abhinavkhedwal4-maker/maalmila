import { reconcile } from '../domain/reconcile.js';
import { itemDisplayName } from '../domain/catalog.js';
import { escapeHtml } from '../domain/invoice-render.js';

/**
 * Mount the 4-column delivery reconciliation table (Order | Aaya | Kam | Kharab)
 * with inline edits and status chip (Pending / Partial / Complete).
 * @param {HTMLElement} rootEl
 * @param {object} store
 * @param {object} ctx
 * @returns {() => void}
 */
export function mount(rootEl, store, ctx = {}) {
  if (!rootEl) return () => {};

  function render() {
    const order = ctx.getOrder?.();
    if (!order) {
      rootEl.innerHTML = `<div class="empty-card">Koi open order nahi mila. Pehle Order page se PO banayein ya Settings mein "Load demo shop" dabayein.</div>`;
      return;
    }

    const draftReceipt = ctx.getDraftReceipt?.() ?? order.receipt ?? [];
    const { lines, status } = reconcile(order.lines, draftReceipt);
    const items = ctx.items || [];
    const lang = store.get().lang || 'hi';

    rootEl.innerHTML = `
      <div class="reconcile-card">
        <div class="card-head">
          <div>
            <strong>${escapeHtml(order.id)}</strong> — ${escapeHtml(order.supplier || 'Unknown Supplier')}
          </div>
          <span class="status-chip status-${escapeHtml(status.toLowerCase())}">
            ${status === 'Complete' ? '✓' : (status === 'Partial' ? '⚠' : '⏳')} ${escapeHtml(status)}
          </span>
        </div>

        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Item / सामान</th>
                <th class="num">Order</th>
                <th class="num">Aaya (Recd)</th>
                <th class="num">Kam (Miss)</th>
                <th class="num">Kharab (Dmg)</th>
              </tr>
            </thead>
            <tbody>
              ${lines.map((l, idx) => {
                const it = items.find(x => x.id === l.itemId);
                const label = l.rawName || itemDisplayName(it, lang) || l.itemId;
                return `
                  <tr class="${l.claimQty > 0 ? 'row-warn' : ''}">
                    <td>
                      <strong>${escapeHtml(label)}</strong>
                      <span class="muted">(${escapeHtml(l.unit || 'unit')})</span>
                    </td>
                    <td class="num">${escapeHtml(l.qty)}</td>
                    <td class="num">
                      <input type="number" min="0" step="0.5" class="cell-input recd-input" data-idx="${idx}"
                        value="${l.received == null ? '' : escapeHtml(l.received)}" placeholder="?" aria-label="Received for ${escapeHtml(label)}" />
                    </td>
                    <td class="num">${l.missing == null ? '—' : escapeHtml(l.missing)}</td>
                    <td class="num">
                      <input type="number" min="0" step="0.5" class="cell-input dmg-input" data-idx="${idx}"
                        value="${escapeHtml(l.damaged || 0)}" aria-label="Damaged for ${escapeHtml(label)}" />
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    rootEl.querySelectorAll('.recd-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const idx = Number(e.target.dataset.idx);
        const val = e.target.value === '' ? null : Math.max(0, Number(e.target.value));
        ctx.onEditLine?.(idx, { received: val });
      });
    });

    rootEl.querySelectorAll('.dmg-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const idx = Number(e.target.dataset.idx);
        const val = Math.max(0, Number(e.target.value || 0));
        ctx.onEditLine?.(idx, { damaged: val });
      });
    });
  }

  render();
  return store.subscribe(render);
}
