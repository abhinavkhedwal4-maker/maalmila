import { bootPage } from './shared.js';
import { parseOrder } from './nlp/parse-order.js';
import { itemDisplayName } from './domain/catalog.js';
import { escapeHtml } from './domain/invoice-render.js';
import { mount as mountMic } from './ui/mic-button.js';
import { mount as mountConfirm } from './ui/confirm-sheet.js';

const ctx = await bootPage('order');
const { store, index, items, recognizer, speaker, toast } = ctx;

let draftOrder = null;

function renderOrdersList() {
  const listEl = document.getElementById('orders-list');
  if (!listEl) return;
  const orders = store.get().orders || [];
  if (!orders.length) {
    listEl.innerHTML = `<div class="empty-card">Abhi koi order save nahi hua hai. Upar mic ya typed box se order banayein.</div>`;
    return;
  }
  listEl.innerHTML = orders.map(o => `
    <article class="list-card">
      <div class="card-head">
        <div><strong>${escapeHtml(o.id)}</strong> — ${escapeHtml(o.supplier || 'Supplier')}</div>
        <span class="status-chip status-${escapeHtml(o.status.toLowerCase())}">
          ${o.status === 'Complete' ? '✓' : (o.status === 'Partial' ? '⚠' : '⏳')} ${escapeHtml(o.status)}
        </span>
      </div>
      <ul class="compact-list">
        ${o.lines.map(l => {
          const it = items.find(x => x.id === l.itemId);
          const name = l.rawName || itemDisplayName(it, store.get().lang) || l.itemId;
          return `<li>${escapeHtml(l.qty)} ${escapeHtml(l.unit || '')} ${escapeHtml(name)}</li>`;
        }).join('')}
      </ul>
      <div class="card-foot">
        <a class="btn btn-secondary" href="/pages/delivery.html?order=${encodeURIComponent(o.id)}">Check Delivery / डिलीवरी जांचें →</a>
      </div>
    </article>
  `).join('');
}

function buildReadBack(order) {
  const sup = order.supplier ? `${order.supplier} ko: ` : 'Order: ';
  const itemsText = order.lines.map(l => `${l.qty} ${l.unit || ''} ${l.rawName || l.itemId}`).join(', ');
  return `${sup}${itemsText}. Kya yeh save karein?`;
}

function getSheet() {
  if (!draftOrder) return null;
  const missingSup = !draftOrder.supplier;
  const ambigWarnings = (draftOrder.warnings || []).filter(w => w.code === 'AMBIGUOUS_K');
  const canConfirm = !missingSup && draftOrder.lines.length > 0 && ambigWarnings.length === 0;

  const bodyHtml = `
    <div class="field-row">
      <label for="order-supplier-input"><strong>Supplier / व्यापारी:</strong></label>
      <div class="inline-group">
        <input id="order-supplier-input" class="inline-input" type="text"
          value="${escapeHtml(draftOrder.supplier || '')}"
          placeholder="Supplier ka naam bolein ya likhein (e.g. Sharma Traders)" />
        <button type="button" class="btn btn-secondary" id="ask-supplier-btn">Speak Name</button>
      </div>
    </div>
    ${ambigWarnings.map(w => `
      <div class="clarify-banner" role="alert">
        <span>"${escapeHtml(w.asQty)}k" matlab?</span>
        <button type="button" class="btn btn-secondary ord-k-btn" data-line="${w.line}" data-qty="${w.asQty}">
          ${escapeHtml(w.asQty)} kilo rakhein
        </button>
      </div>
    `).join('')}
    <table class="data-table">
      <thead><tr><th>Item</th><th class="num">Qty</th><th>Unit</th></tr></thead>
      <tbody>
        ${draftOrder.lines.map((l, idx) => {
          const it = items.find(x => x.id === l.itemId);
          const label = l.rawName || itemDisplayName(it, store.get().lang) || l.itemId;
          return `
            <tr>
              <td>${escapeHtml(label)} ${l.itemId ? '' : '<span class="badge badge-warn">custom</span>'}</td>
              <td class="num"><input type="number" min="0.25" step="0.25" class="cell-input ord-qty" data-idx="${idx}" value="${escapeHtml(l.qty)}" /></td>
              <td><input type="text" class="cell-input ord-unit" data-idx="${idx}" value="${escapeHtml(l.unit || it?.defaultUnit || '')}" /></td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;

  return {
    title: 'Order Confirm Karein / Confirm Purchase Order',
    warnings: draftOrder.warnings,
    bodyHtml,
    canConfirm,
    confirmLabel: 'Confirm & Save Order',
    readBackText: canConfirm ? buildReadBack(draftOrder) : null,
    bindBody(el) {
      if (!el) return;
      el.querySelector('#order-supplier-input')?.addEventListener('input', e => {
        draftOrder.supplier = e.target.value.trim() || null;
        const btn = document.getElementById('mm-confirm-yes');
        if (btn) btn.disabled = !(draftOrder.supplier && draftOrder.lines.length && !draftOrder.warnings.some(w => w.code === 'AMBIGUOUS_K'));
      });
      el.querySelector('#ask-supplier-btn')?.addEventListener('click', async () => {
        await speaker.speak('Supplier ka naam boliye', store.get().lang === 'en' ? 'en' : 'hi');
        const res = await recognizer.listen();
        if (res?.text) {
          draftOrder.supplier = res.text.trim();
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
        } else {
          toast('Supplier ka naam type karein', 'warn');
        }
      });
      el.querySelectorAll('.ord-k-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.line);
          draftOrder.lines[idx].qty = Number(btn.dataset.qty);
          draftOrder.lines[idx].unit = draftOrder.lines[idx].unit || 'kg';
          draftOrder.warnings = draftOrder.warnings.filter(w => !(w.code === 'AMBIGUOUS_K' && w.line === idx));
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
        });
      });
      el.querySelectorAll('.ord-qty').forEach(inp => {
        inp.addEventListener('change', e => {
          draftOrder.lines[Number(e.target.dataset.idx)].qty = Math.max(0.25, Number(e.target.value || 1));
        });
      });
      el.querySelectorAll('.ord-unit').forEach(inp => {
        inp.addEventListener('change', e => {
          draftOrder.lines[Number(e.target.dataset.idx)].unit = e.target.value.trim() || null;
        });
      });
    },
    onConfirm() {
      if (!draftOrder?.supplier || !draftOrder.lines.length) {
        toast('Supplier aur item zaroori hai', 'warn');
        return;
      }
      store.dispatch({
        type: 'ORDER_ADD',
        payload: { supplier: draftOrder.supplier, lines: draftOrder.lines }
      });
      toast(`Order saved for ${draftOrder.supplier}`, 'success');
      draftOrder = null;
      store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
    },
    onCancel() {
      draftOrder = null;
      store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
    }
  };
}

mountMic(document.getElementById('mic-mount'), store, {
  recognizer,
  speaker,
  placeholder: 'e.g. "Sharma Traders 20 tel packet 10 chawal bori 15 sabun box"',
  examples: [
    'Sharma Traders 20 tel packet 10 chawal bori 15 sabun box',
    '20 tel packet aur 5 kilo cheeni bhejo'
  ],
  async onTranscript(text) {
    const lex = await ctx.resolveLex(text);
    const parsed = parseOrder(text, { lex, index });
    if (!parsed.lines.length) {
      toast('Koi item nahi mila — saman aur matra bolein', 'warn');
      return;
    }
    draftOrder = parsed;
    if (!draftOrder.supplier) {
      speaker.speak('Supplier ka naam boliye ya type karein', store.get().lang === 'en' ? 'en' : 'hi');
    } else {
      speaker.speak(buildReadBack(draftOrder), store.get().lang === 'en' ? 'en' : 'hi');
    }
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  }
});

mountConfirm(document.getElementById('confirm-mount'), store, {
  ...ctx,
  getSheet
});

renderOrdersList();
store.subscribe(renderOrdersList);
