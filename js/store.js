import { reconcile, claimLines, keyOf } from './domain/reconcile.js';
import { buildBill } from './domain/billing.js';
import { toBase } from './nlp/units.js';

const KEY = 'maalmila:v1';
const init = {
  lang: 'hi',
  orders: [],
  claims: [],
  sales: [],
  draftSale: null,
  stock: {},
  seq: { po: 0, cl: 0, bl: 0 }
};

function applyStockDelta(stock, itemId, qty, unit, sign) {
  if (!itemId || !Number.isFinite(qty) || qty === 0) return stock;
  const base = toBase({ qty, unit: unit || 'pcs' });
  const prev = stock[itemId];
  if (!prev) {
    if (sign < 0) return stock;
    return { ...stock, [itemId]: { qty: Math.max(0, +(base.qty * sign).toFixed(3)), unit: base.unit } };
  }
  if (prev.unit !== base.unit) return stock;
  const nextQty = Math.max(0, +(prev.qty + base.qty * sign).toFixed(3));
  return { ...stock, [itemId]: { qty: nextQty, unit: prev.unit } };
}

function receiptUsableMap(orderLines, receipt = []) {
  const byKey = new Map(receipt.map(r => [keyOf(r), r]));
  const map = new Map();
  for (const ol of orderLines || []) {
    if (!ol.itemId) continue;
    const r = byKey.get(keyOf(ol));
    if (!r || r.received == null) continue;
    const usable = Math.max(0, r.received - (r.damaged || 0));
    map.set(ol.itemId, { qty: usable, unit: ol.unit || 'pcs' });
  }
  return map;
}

export function createStore(storage = globalThis.localStorage, items = []) {
  const subs = new Set();
  let state = (() => {
    try {
      const parsed = JSON.parse(storage?.getItem(KEY) || '{}');
      return { ...init, ...parsed, seq: { ...init.seq, ...(parsed.seq || {}) }, stock: { ...(parsed.stock || {}) } };
    } catch {
      return { ...init };
    }
  })();

  function reduce(s, { type, payload: p }) {
    switch (type) {
      case 'LANG_SET':
        return { ...s, lang: p };

      case 'ORDER_ADD': {
        const n = s.seq.po + 1;
        return {
          ...s,
          seq: { ...s.seq, po: n },
          orders: [{ id: 'PO-' + n, supplier: p.supplier, lines: p.lines, status: 'Pending', receipt: [], ts: Date.now() }, ...s.orders]
        };
      }

      case 'RECEIPT_APPLY': {
        const target = s.orders.find(o => o.id === p.orderId);
        if (!target) return s;
        const prevUsable = receiptUsableMap(target.lines, target.receipt);
        const nextUsable = receiptUsableMap(target.lines, p.receipt);
        let nextStock = { ...(s.stock || {}) };
        const allIds = new Set([...prevUsable.keys(), ...nextUsable.keys()]);
        for (const id of allIds) {
          const prevEntry = prevUsable.get(id);
          const nextEntry = nextUsable.get(id);
          const unit = nextEntry?.unit || prevEntry?.unit || 'pcs';
          const delta = (nextEntry?.qty || 0) - (prevEntry?.qty || 0);
          if (delta !== 0) {
            nextStock = applyStockDelta(nextStock, id, Math.abs(delta), unit, delta > 0 ? 1 : -1);
          }
        }
        return {
          ...s,
          stock: nextStock,
          orders: s.orders.map(o => o.id !== p.orderId ? o : { ...o, receipt: p.receipt, status: reconcile(o.lines, p.receipt).status })
        };
      }

      case 'CLAIM_SEND': {
        const o = s.orders.find(x => x.id === p.orderId);
        if (!o || s.claims.some(c => c.orderId === o.id)) return s;
        const n = s.seq.cl + 1;
        return {
          ...s,
          seq: { ...s.seq, cl: n },
          claims: [{ id: 'CL-' + n, orderId: o.id, supplier: o.supplier, lines: claimLines(reconcile(o.lines, o.receipt).lines), status: 'Sent', ts: Date.now() }, ...s.claims]
        };
      }

      case 'CLAIM_ACK':
        return { ...s, claims: s.claims.map(c => c.id === p.claimId ? { ...c, status: p.status } : c) };

      case 'SALE_ADD':
        return { ...s, draftSale: p.lines };

      case 'SALE_LINE_UPDATE': {
        if (!s.draftSale || p.index < 0 || p.index >= s.draftSale.length) return s;
        const next = s.draftSale.map((l, idx) => (idx === p.index ? { ...l, ...p.patch } : l));
        return { ...s, draftSale: next };
      }

      case 'SALE_LINE_REMOVE': {
        if (!s.draftSale || p.index < 0 || p.index >= s.draftSale.length) return s;
        const next = s.draftSale.filter((_, idx) => idx !== p.index);
        return { ...s, draftSale: next.length ? next : [] };
      }

      case 'SALE_CLEAR':
        return { ...s, draftSale: null };

      case 'SALE_FINALIZE': {
        if (!s.draftSale) return s;
        const activeItems = p?.items || items;
        const bill = buildBill(s.draftSale, activeItems, { gstPercent: p?.gstPercent || 0 });
        if (!bill.complete) return s; // never finalize an unpriced bill
        let nextStock = { ...(s.stock || {}) };
        const stockDeducted = [];
        for (const l of bill.lines) {
          if (!l.itemId) continue;
          const it = activeItems.find(x => x.id === l.itemId);
          const unit = l.unit || it?.defaultUnit || 'pcs';
          const base = toBase({ qty: l.qty, unit });
          const cur = nextStock[l.itemId];
          if (cur && cur.unit === base.unit && cur.qty > 0) {
            const deducted = Math.min(cur.qty, base.qty);
            nextStock = applyStockDelta(nextStock, l.itemId, deducted, unit === base.unit ? unit : base.unit, -1);
            stockDeducted.push({ itemId: l.itemId, qty: deducted, unit: base.unit });
          }
        }
        const n = s.seq.bl + 1;
        return {
          ...s,
          stock: nextStock,
          seq: { ...s.seq, bl: n },
          draftSale: null,
          sales: [{
            id: 'BL-' + n,
            customer: p?.customer || '',
            gstPercent: p?.gstPercent || 0,
            stockDeducted,
            voided: false,
            ...bill,
            ts: Date.now()
          }, ...s.sales]
        };
      }

      case 'SALE_VOID': {
        const target = s.sales.find(x => x.id === p.saleId);
        if (!target || target.voided) return s;
        let nextStock = { ...(s.stock || {}) };
        for (const d of target.stockDeducted || []) {
          nextStock = applyStockDelta(nextStock, d.itemId, d.qty, d.unit, 1);
        }
        return {
          ...s,
          stock: nextStock,
          sales: s.sales.map(x => (x.id === p.saleId ? { ...x, voided: true, voidedAt: Date.now() } : x))
        };
      }

      case 'STOCK_ADJUST': {
        const nextStock = applyStockDelta(s.stock || {}, p.itemId, p.qty, p.unit, 1);
        return { ...s, stock: nextStock };
      }

      case 'STOCK_SET': {
        const base = toBase({ qty: Math.max(0, p.qty), unit: p.unit || 'pcs' });
        return { ...s, stock: { ...(s.stock || {}), [p.itemId]: { qty: +base.qty.toFixed(3), unit: base.unit } } };
      }

      case 'RESET':
        return { ...init, seq: { ...init.seq }, stock: {} };

      default:
        return s;
    }
  }

  return {
    get: () => state,
    subscribe: f => (subs.add(f), () => subs.delete(f)),
    dispatch(a) {
      state = reduce(state, a);
      try { storage?.setItem(KEY, JSON.stringify(state)); } catch {}
      subs.forEach(f => f(state));
    }
  };
}
