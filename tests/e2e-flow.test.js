import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildLexicon } from '../js/nlp/lexicon-loader.js';
import { buildIndex } from '../js/nlp/item-matcher.js';
import { parseOrder } from '../js/nlp/parse-order.js';
import { parseReceipt } from '../js/nlp/parse-receipt.js';
import { parseAck } from '../js/nlp/parse-ack.js';
import { parseSale } from '../js/nlp/parse-sale.js';
import { fillOk } from '../js/domain/reconcile.js';
import { buildBill, formatINR } from '../js/domain/billing.js';
import { buildClaimMessage, whatsappClaimUrl } from '../js/domain/claims.js';
import { renderBillHtml, renderClaimHtml } from '../js/domain/invoice-render.js';
import { seedDemoPrices, mergeCatalogPrices } from '../js/domain/catalog.js';
import { createStore } from '../js/store.js';

const rawItems = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));
const hi = JSON.parse(fs.readFileSync(new URL('../lexicon/hi.json', import.meta.url), 'utf8'));
const en = JSON.parse(fs.readFileSync(new URL('../lexicon/en.json', import.meta.url), 'utf8'));
const lex = buildLexicon([hi, en]);

function memStorage() {
  const m = new Map();
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

test('full MaalMila typed demo flow works end to end from Order -> Delivery -> Claim -> Supplier Ack -> Bill', () => {
  const storage = memStorage();
  const overrides = seedDemoPrices(storage);
  const items = mergeCatalogPrices(rawItems, overrides);
  const index = buildIndex(items);
  const store = createStore(storage, items);

  // 1. Place Order
  const ordParsed = parseOrder('Sharma Traders 20 tel packet 10 chawal bori 15 sabun box', { lex, index });
  assert.equal(ordParsed.supplier, 'Sharma Traders');
  assert.equal(ordParsed.lines.length, 3);
  store.dispatch({ type: 'ORDER_ADD', payload: { supplier: ordParsed.supplier, lines: ordParsed.lines } });
  const po = store.get().orders[0];
  assert.equal(po.id, 'PO-1');

  // 2. Delivery Check (shortage + damage + baaki sab theek)
  const recParsed = parseReceipt('tel 18 aaye ek packet damaged baaki sab theek', {
    lex,
    index,
    orderLines: po.lines
  });
  assert.equal(recParsed.allOk, true);
  const fullReceipt = fillOk(po.lines, recParsed.lines);
  store.dispatch({ type: 'RECEIPT_APPLY', payload: { orderId: po.id, receipt: fullReceipt } });
  assert.equal(store.get().orders[0].status, 'Partial');

  // 3. Create & Send Claim Note
  store.dispatch({ type: 'CLAIM_SEND', payload: { orderId: po.id } });
  const claim = store.get().claims[0];
  assert.equal(claim.id, 'CL-1');
  assert.equal(claim.status, 'Sent');
  assert.match(buildClaimMessage(claim, items), /2 kam \(missing\), 1 kharab \(damaged\)/);
  assert.ok(whatsappClaimUrl(claim, items).startsWith('https://wa.me/?text='));
  assert.ok(renderClaimHtml(claim, items).includes('Sharma Traders'));

  // 4. Simulated Supplier Ack
  const ackStatus = parseAck('haan manzoor hai', { lex });
  assert.equal(ackStatus, 'Accepted');
  store.dispatch({ type: 'CLAIM_ACK', payload: { claimId: claim.id, status: ackStatus } });
  assert.equal(store.get().claims[0].status, 'Accepted');

  // 5. Customer Bill ("8K paneer do kilo paneer" + AMBIGUOUS_K resolution + GST)
  const saleParsed = parseSale('8K paneer do kilo paneer', { lex, index });
  assert.equal(saleParsed.lines.length, 2);
  assert.ok(saleParsed.warnings.some(w => w.code === 'AMBIGUOUS_K'));

  // Resolve 8k as 8 kg
  saleParsed.lines[0].qty = 8;
  saleParsed.lines[0].unit = 'kg';

  store.dispatch({ type: 'SALE_ADD', payload: { lines: saleParsed.lines } });
  const preview = buildBill(store.get().draftSale, items, { gstPercent: 5 });
  assert.equal(preview.complete, true);
  assert.equal(preview.subtotalPaise, 400000); // 10 kg * Rs 400 = Rs 4000
  assert.equal(preview.gstPaise, 20000);       // 5% = Rs 200
  assert.equal(preview.totalPaise, 420000);    // Rs 4200

  store.dispatch({ type: 'SALE_FINALIZE', payload: { gstPercent: 5, customer: 'Walk-in', items } });
  const finalized = store.get().sales[0];
  assert.equal(finalized.id, 'BL-1');
  assert.equal(finalized.totalPaise, 420000);
  assert.match(formatINR(finalized.totalPaise), /4,200\.00/);
  assert.ok(renderBillHtml(finalized, { id: finalized.id, customer: finalized.customer, gstPercent: 5, items }).includes('BL-1'));
});
