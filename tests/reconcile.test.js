import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { keyOf, reconcileLine, reconcile, fillOk, claimLines } from '../js/domain/reconcile.js';
import { createStore } from '../js/store.js';

const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));

function memStorage() {
  const m = new Map();
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

test('reconcile, fillOk, and claimLines handle partial, complete, and pending receipts', () => {
  const orderLines = [
    { itemId: 'cooking_oil', rawName: 'tel', qty: 20, unit: 'packet' },
    { itemId: 'rice', rawName: 'chawal', qty: 10, unit: 'bag' },
    { itemId: 'soap', rawName: 'sabun', qty: 15, unit: 'box' }
  ];
  assert.equal(keyOf(orderLines[0]), 'cooking_oil');

  const partialReceipt = [{ itemId: 'cooking_oil', rawName: 'tel', received: 18, damaged: 1 }];
  const filled = fillOk(orderLines, partialReceipt);
  assert.equal(filled.length, 3);
  const rec = reconcile(orderLines, filled);
  assert.equal(rec.status, 'Partial');
  assert.equal(rec.lines[0].missing, 2);
  assert.equal(rec.lines[0].damaged, 1);
  assert.equal(rec.lines[0].claimQty, 3);
  assert.equal(rec.lines[1].claimQty, 0);

  const claims = claimLines(rec.lines);
  assert.deepEqual(claims, [{ name: 'tel', itemId: 'cooking_oil', missing: 2, damaged: 1 }]);

  const okAll = reconcile(orderLines, fillOk(orderLines, []));
  assert.equal(okAll.status, 'Complete');
  assert.deepEqual(claimLines(okAll.lines), []);

  const linePending = reconcileLine(orderLines[0], undefined);
  assert.equal(linePending.received, null);
  assert.equal(linePending.claimQty, null);
});

test('store reducers manage orders, receipts, claims, and sales safely', () => {
  const store = createStore(memStorage(), items);
  assert.equal(store.get().lang, 'hi');

  store.dispatch({ type: 'LANG_SET', payload: 'en' });
  assert.equal(store.get().lang, 'en');

  store.dispatch({
    type: 'ORDER_ADD',
    payload: {
      supplier: 'Sharma Traders',
      lines: [
        { itemId: 'cooking_oil', rawName: 'tel', qty: 20, unit: 'packet' },
        { itemId: 'rice', rawName: 'chawal', qty: 10, unit: 'bag' }
      ]
    }
  });
  assert.equal(store.get().orders.length, 1);
  assert.equal(store.get().orders[0].id, 'PO-1');
  assert.equal(store.get().orders[0].status, 'Pending');

  store.dispatch({
    type: 'RECEIPT_APPLY',
    payload: {
      orderId: 'PO-1',
      receipt: [
        { itemId: 'cooking_oil', rawName: 'tel', received: 18, damaged: 1 },
        { itemId: 'rice', rawName: 'chawal', received: 10, damaged: 0 }
      ]
    }
  });
  assert.equal(store.get().orders[0].status, 'Partial');

  store.dispatch({ type: 'CLAIM_SEND', payload: { orderId: 'PO-1' } });
  assert.equal(store.get().claims.length, 1);
  assert.equal(store.get().claims[0].id, 'CL-1');
  assert.equal(store.get().claims[0].status, 'Sent');

  // Duplicate CLAIM_SEND for same order should be ignored
  store.dispatch({ type: 'CLAIM_SEND', payload: { orderId: 'PO-1' } });
  assert.equal(store.get().claims.length, 1);

  store.dispatch({ type: 'CLAIM_ACK', payload: { claimId: 'CL-1', status: 'Accepted' } });
  assert.equal(store.get().claims[0].status, 'Accepted');

  // Unpriced draft sale must not finalize
  store.dispatch({
    type: 'SALE_ADD',
    payload: { lines: [{ itemId: 'unknown', rawName: 'xyz', qty: 1, unit: 'kg', unitPricePaise: null, lineTotalPaise: null }] }
  });
  store.dispatch({ type: 'SALE_FINALIZE', payload: {} });
  assert.equal(store.get().sales.length, 0);

  // Priced draft sale finalizes
  store.dispatch({
    type: 'SALE_ADD',
    payload: { lines: [{ itemId: 'paneer', rawName: 'paneer', qty: 2, unit: 'kg', unitPricePaise: 40000, lineTotalPaise: null }] }
  });
  store.dispatch({ type: 'SALE_FINALIZE', payload: { gstPercent: 0, customer: 'Walk-in' } });
  assert.equal(store.get().sales.length, 1);
  assert.equal(store.get().sales[0].totalPaise, 80000);
  assert.equal(store.get().draftSale, null);
});
