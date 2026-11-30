import { bootPage } from './shared.js';
import { parseReceipt } from './nlp/parse-receipt.js';
import { parseNumber } from './nlp/numbers.js';
import { tokenize } from './nlp/normalize.js';
import { openOrder, openOrders, orderById } from './domain/orders.js';
import { fillOk, reconcile, keyOf } from './domain/reconcile.js';
import { itemDisplayName } from './domain/catalog.js';
import { escapeHtml } from './domain/invoice-render.js';
import { mount as mountMic } from './ui/mic-button.js';
import { mount as mountReconcile } from './ui/reconcile-table.js';
import { mount as mountConfirm } from './ui/confirm-sheet.js';

const ctx = await bootPage('delivery');
const { store, index, items, recognizer, speaker, toast } = ctx;

const params = new URLSearchParams(globalThis.location?.search || '');
let selectedOrderId = params.get('order') || openOrder(store.get().orders)?.id || null;
let draftReceipt = [];
let pendingConfirm = false;

function currentOrder() {
  const orders = store.get().orders || [];
  if (selectedOrderId) {
    const found = orderById(orders, selectedOrderId);
    if (found) return found;
  }
  const open = openOrder(orders) || orders[0] || null;
  selectedOrderId = open?.id || null;
  return open;
}

function syncOrderPicker() {
  const wrap = document.getElementById('order-select-mount');
  if (!wrap) return;
  const orders = store.get().orders || [];
  const cur = currentOrder();
  if (!orders.length) {
    wrap.innerHTML = '';
    return;
  }
  wrap.innerHTML = `
    <div class="field-row">
      <label for="delivery-order-select"><strong>Order Chunein / Select PO:</strong></label>
      <select id="delivery-order-select" class="inline-select">
        ${orders.map(o => `
          <option value="${escapeHtml(o.id)}" ${o.id === cur?.id ? 'selected' : ''}>
            ${escapeHtml(o.id)} — ${escapeHtml(o.supplier)} (${escapeHtml(o.status)})
          </option>
        `).join('')}
      </select>
      <button type="button" class="btn btn-secondary" id="btn-all-ok">Baaki Sab Theek / All Rest OK</button>
    </div>
  `;
  wrap.querySelector('#delivery-order-select')?.addEventListener('change', e => {
    selectedOrderId = e.target.value;
    const ord = currentOrder();
    draftReceipt = [...(ord?.receipt || [])];
    pendingConfirm = false;
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  });
  wrap.querySelector('#btn-all-ok')?.addEventListener('click', () => {
    const ord = currentOrder();
    if (!ord) return;
    draftReceipt = fillOk(ord.lines, draftReceipt);
    pendingConfirm = true;
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  });
}

function renderUnmentionedPrompt() {
  const el = document.getElementById('unmentioned-mount');
  if (!el) return;
  const ord = currentOrder();
  if (!ord) {
    el.innerHTML = '';
    return;
  }
  const rec = reconcile(ord.lines, draftReceipt);
  const missingLine = rec.lines.find(l => l.received == null);
  if (!missingLine) {
    if (rec.status === 'Partial' && ord.status === 'Partial') {
      el.innerHTML = `<div class="info-banner">Delivery Partial hai — <a href="/pages/claims.html">Claims page par claim bhejein →</a></div>`;
    } else {
      el.innerHTML = '';
    }
    return;
  }

  const it = items.find(x => x.id === missingLine.itemId);
  const label = missingLine.rawName || itemDisplayName(it, store.get().lang) || missingLine.itemId;
  el.innerHTML = `
    <div class="clarify-banner" role="region" aria-label="Missing delivery line">
      <span><strong>${escapeHtml(label)}</strong> kitna aaya? (Order: ${escapeHtml(missingLine.qty)} ${escapeHtml(missingLine.unit || '')})</span>
      <button type="button" class="btn btn-secondary" id="ask-line-voice">Speak Qty</button>
      <button type="button" class="btn btn-secondary" id="mark-line-ok">Poora ${escapeHtml(missingLine.qty)} aaya</button>
    </div>
  `;
  el.querySelector('#mark-line-ok')?.addEventListener('click', () => {
    mergeReceiptLines([{ itemId: missingLine.itemId, rawName: missingLine.rawName, received: missingLine.qty, damaged: 0 }]);
    pendingConfirm = true;
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  });
  el.querySelector('#ask-line-voice')?.addEventListener('click', async () => {
    await speaker.speak(`${label} kitna aaya?`, store.get().lang === 'en' ? 'en' : 'hi');
    const res = await recognizer.listen();
    if (!res?.text) return;
    const lex = await ctx.resolveLex(res.text);
    const n = parseNumber(tokenize(res.text), 0, lex);
    if (n) {
      mergeReceiptLines([{ itemId: missingLine.itemId, rawName: missingLine.rawName, received: n.kForm ? n.value / 1000 : n.value, damaged: 0 }]);
      pendingConfirm = true;
      store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
    } else {
      toast('Matra samajh nahi aayi — table mein number daalein', 'warn');
    }
  });
}

function mergeReceiptLines(newLines) {
  const by = new Map(draftReceipt.map(r => [keyOf(r), { ...r }]));
  for (const r of newLines) {
    const k = keyOf(r);
    const prev = by.get(k);
    if (prev) {
      if (r.received != null) prev.received = r.received;
      if (r.damaged) prev.damaged = r.damaged;
    } else {
      by.set(k, { ...r });
    }
  }
  draftReceipt = [...by.values()];
}

const initial = currentOrder();
if (initial?.receipt?.length) draftReceipt = [...initial.receipt];

mountMic(document.getElementById('mic-mount'), store, {
  recognizer,
  speaker,
  placeholder: 'e.g. "tel 18 aaye ek packet damaged baaki sab theek"',
  examples: [
    'tel 18 aaye ek packet damaged baaki sab theek',
    '18 tel aaye 10 chawal aaye 14 sabun aaye ek kharab'
  ],
  async onTranscript(text) {
    const ord = currentOrder();
    if (!ord) {
      toast('Pehle koi order banayein', 'warn');
      return;
    }
    const lex = await ctx.resolveLex(text);
    const parsed = parseReceipt(text, { lex, index, orderLines: ord.lines });
    mergeReceiptLines(parsed.lines);
    if (parsed.allOk) {
      draftReceipt = fillOk(ord.lines, draftReceipt);
    }
    pendingConfirm = draftReceipt.length > 0;
    const rec = reconcile(ord.lines, draftReceipt);
    const summary = rec.lines.map(l => `${l.rawName || l.itemId}: ${l.received ?? '?'} aaye, ${l.damaged} kharab`).join(', ');
    speaker.speak(`${summary}. Save karein?`, store.get().lang === 'en' ? 'en' : 'hi');
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  }
});

mountReconcile(document.getElementById('reconcile-mount'), store, {
  ...ctx,
  getOrder: currentOrder,
  getDraftReceipt: () => draftReceipt,
  onEditLine(idx, patch) {
    const ord = currentOrder();
    if (!ord) return;
    const ol = ord.lines[idx];
    const k = keyOf(ol);
    const existing = draftReceipt.find(r => keyOf(r) === k) || { itemId: ol.itemId, rawName: ol.rawName, received: null, damaged: 0 };
    mergeReceiptLines([{ ...existing, ...patch }]);
    pendingConfirm = true;
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  }
});

mountConfirm(document.getElementById('confirm-mount'), store, {
  ...ctx,
  getSheet() {
    const ord = currentOrder();
    if (!ord || !pendingConfirm || !draftReceipt.length) return null;
    const rec = reconcile(ord.lines, draftReceipt);
    const summary = rec.lines.map(l => `${l.rawName || l.itemId}: aaya ${l.received ?? '—'}, kam ${l.missing ?? '—'}, kharab ${l.damaged}`).join(' | ');
    return {
      title: `Delivery Save Karein (${ord.id} — Status: ${rec.status})`,
      bodyHtml: `<p>${escapeHtml(summary)}</p>`,
      confirmLabel: 'Confirm & Save Delivery',
      readBackText: `${ord.id} status ${rec.status}. ${summary}. Save karein?`,
      onConfirm() {
        store.dispatch({ type: 'RECEIPT_APPLY', payload: { orderId: ord.id, receipt: draftReceipt } });
        pendingConfirm = false;
        toast(`${ord.id} delivery saved (${rec.status})`, rec.status === 'Complete' ? 'success' : 'warn');
      },
      onCancel() {
        pendingConfirm = false;
        store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
      }
    };
  }
});

syncOrderPicker();
renderUnmentionedPrompt();
store.subscribe(() => {
  syncOrderPicker();
  renderUnmentionedPrompt();
});
void openOrders;
