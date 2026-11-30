import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildLexicon } from '../js/nlp/lexicon-loader.js';
import { buildIndex } from '../js/nlp/item-matcher.js';
import { parseSale } from '../js/nlp/parse-sale.js';
import { parseBillCommand } from '../js/nlp/parse-bill-command.js';
import { lexiconLangsFor } from '../js/voice/lang-detect.js';
import { evaluateLineGuard } from '../js/ui/bill-view.js';
import { buildBill, priceLine } from '../js/domain/billing.js';
import { buildBillMessage, whatsappBillUrl } from '../js/domain/invoice-render.js';
import { todaySalesSummary, checkLineStock, formatStockEntry } from '../js/domain/sales-summary.js';
import { speak } from '../js/voice/speaker.js';
import { createStore } from '../js/store.js';

const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));
const harness = JSON.parse(fs.readFileSync(new URL('./fixtures/bol-bill.json', import.meta.url), 'utf8'));
const index = buildIndex(items);

const lexByLang = {
  hi: JSON.parse(fs.readFileSync(new URL('../lexicon/hi.json', import.meta.url), 'utf8')),
  en: JSON.parse(fs.readFileSync(new URL('../lexicon/en.json', import.meta.url), 'utf8'))
};

function memStorage() {
  const m = new Map();
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k)
  };
}

test('Bol-Bill 46-sentence hand-written accuracy harness passes across all 10 categories', () => {
  assert.ok(harness.length >= 40, 'requires at least 40 sentences');
  const stats = new Map();

  for (const fx of harness) {
    if (!stats.has(fx.cat)) stats.set(fx.cat, { pass: 0, total: 0 });
    const catStat = stats.get(fx.cat);
    catStat.total++;

    const lex = buildLexicon(lexiconLangsFor(fx.lang, fx.text).map(l => lexByLang[l]));
    const res = parseSale(fx.text, { lex, index });

    assert.equal(res.lines.length, fx.expect.lines.length, `[${fx.cat}] line count for "${fx.text}"`);
    fx.expect.lines.forEach((exp, idx) => {
      const got = res.lines[idx];
      assert.equal(got.itemId, exp.itemId, `[${fx.cat}] itemId for "${fx.text}" [${idx}]`);
      assert.equal(got.qty, exp.qty, `[${fx.cat}] qty for "${fx.text}" [${idx}]`);
      assert.equal(got.unit, exp.unit, `[${fx.cat}] unit for "${fx.text}" [${idx}]`);
      if (exp.unitPricePaise !== undefined) {
        assert.equal(got.unitPricePaise, exp.unitPricePaise, `[${fx.cat}] unitPricePaise for "${fx.text}"`);
      }
      if (exp.lineTotalPaise !== undefined) {
        assert.equal(got.lineTotalPaise, exp.lineTotalPaise, `[${fx.cat}] lineTotalPaise for "${fx.text}"`);
      }
    });
    assert.deepEqual(res.warnings.map(w => w.code), fx.expect.warnings, `[${fx.cat}] warnings for "${fx.text}"`);
    catStat.pass++;
  }

  const report = [...stats.entries()].map(([category, s]) => ({
    category,
    passed: `${s.pass}/${s.total}`
  }));
  console.table(report);
});

test('Bol-Bill handles unknown items and accuracy guards (unit mismatch, implausible, fuzzy, ambiguous_k, no_qty)', () => {
  const lex = buildLexicon([lexByLang.hi, lexByLang.en]);

  const unk = parseSale('2 packet haldiram bhujia 50 rupaye', { lex, index });
  assert.equal(unk.lines.length, 1);
  assert.equal(unk.lines[0].itemId, null);
  assert.equal(unk.lines[0].rawName, 'haldiram bhujia');
  assert.equal(unk.lines[0].qty, 2);
  assert.equal(unk.lines[0].unit, 'packet');
  assert.equal(unk.lines[0].lineTotalPaise, 5000);
  assert.ok(unk.warnings.some(w => w.code === 'UNKNOWN_ITEM'));

  const paneer = items.find(i => i.id === 'paneer');
  const mismatch = evaluateLineGuard({ itemId: 'paneer', qty: 2, unit: 'packet', unitPricePaise: null, lineTotalPaise: null }, null, paneer);
  assert.equal(mismatch.unitMismatch, true);
  assert.ok(mismatch.blockers.includes('unit mismatch'));

  const bigQty = evaluateLineGuard({ itemId: 'paneer', qty: 150, unit: 'kg', unitPricePaise: 40000, lineTotalPaise: null }, 6000000, paneer);
  assert.ok(bigQty.blockers.includes('check value'));

  const fuzzy = evaluateLineGuard({ itemId: 'paneer', qty: 2, unit: 'kg', _fuzzyConfirm: true }, 80000, paneer);
  assert.ok(fuzzy.blockers.includes('fuzzy match'));

  const noQty = evaluateLineGuard({ itemId: 'paneer', qty: 1, unit: null, _needsQty: true }, 40000, paneer);
  assert.ok(noQty.blockers.includes('needs qty'));

  const ok = evaluateLineGuard({ itemId: 'paneer', qty: 2, unit: 'kg' }, 80000, paneer);
  assert.equal(ok.status, 'confirmed');
  assert.equal(ok.blockers.length, 0);
});

test('parseBillCommand parses voice corrections, ordinals, cancel, finalize, today sales, and stock queries', () => {
  const lex = buildLexicon([lexByLang.hi, lexByLang.en]);
  const draft = [
    { itemId: 'paneer', rawName: 'paneer', qty: 2, unit: 'kg', unitPricePaise: null, lineTotalPaise: null },
    { itemId: 'curd', rawName: 'dahi', qty: 1, unit: 'kg', unitPricePaise: null, lineTotalPaise: null }
  ];

  assert.deepEqual(parseBillCommand('paneer 3 kilo kar do', { lex, index, draftLines: draft }), {
    type: 'UPDATE_QTY', index: 0, qty: 3, unit: 'kg'
  });
  assert.deepEqual(parseBillCommand('doosra wala hatao', { lex, index, draftLines: draft }), {
    type: 'REMOVE_LINE', index: 1
  });
  assert.deepEqual(parseBillCommand('price 560 kar do', { lex, index, draftLines: draft }), {
    type: 'UPDATE_PRICE', index: 1, unitPricePaise: 56000, lineTotalPaise: null, valuePaise: 56000
  });
  assert.deepEqual(parseBillCommand('undo', { lex, index, draftLines: draft }), { type: 'UNDO' });
  assert.deepEqual(parseBillCommand('pura bill cancel', { lex, index, draftLines: draft }), { type: 'CANCEL_ALL' });
  assert.deepEqual(parseBillCommand('bill banao', { lex, index, draftLines: draft }), { type: 'FINALIZE' });
  assert.deepEqual(parseBillCommand('aaj ki bikri kitni hui', { lex, index, draftLines: draft }), { type: 'QUERY_TODAY_SALES' });
  assert.deepEqual(parseBillCommand('paneer kitna bacha hai', { lex, index, draftLines: draft }), {
    type: 'QUERY_STOCK', itemId: 'paneer', rawName: 'paneer'
  });
});

test('P0/P1/P2 store actions: line edit/remove, soft-void, today summary, WhatsApp bill, and delivery->stock->sale conversion', async () => {
  const store = createStore(memStorage(), items);

  // P0 draft line update & remove
  store.dispatch({
    type: 'SALE_ADD',
    payload: {
      lines: [
        { itemId: 'paneer', rawName: 'paneer', qty: 2, unit: 'kg', unitPricePaise: null, lineTotalPaise: null },
        { itemId: 'curd', rawName: 'dahi', qty: 1, unit: 'kg', unitPricePaise: null, lineTotalPaise: null }
      ]
    }
  });
  store.dispatch({ type: 'SALE_LINE_UPDATE', payload: { index: 0, patch: { qty: 3 } } });
  assert.equal(store.get().draftSale[0].qty, 3);
  store.dispatch({ type: 'SALE_LINE_REMOVE', payload: { index: 1 } });
  assert.equal(store.get().draftSale.length, 1);
  store.dispatch({ type: 'SALE_CLEAR' });
  assert.equal(store.get().draftSale, null);

  // P2 delivery -> stock (2 kg paneer received, 0 damaged = 2000 g base)
  store.dispatch({
    type: 'ORDER_ADD',
    payload: { supplier: 'Dairy Co', lines: [{ itemId: 'paneer', rawName: 'paneer', qty: 2, unit: 'kg' }] }
  });
  store.dispatch({
    type: 'RECEIPT_APPLY',
    payload: { orderId: 'PO-1', receipt: [{ itemId: 'paneer', rawName: 'paneer', received: 2, damaged: 0 }] }
  });
  assert.deepEqual(store.get().stock.paneer, { qty: 2000, unit: 'g' });
  assert.equal(formatStockEntry(store.get().stock.paneer), '2 kg');

  // Re-editing receipt adjusts delta without double counting (1 kg received = 1000 g -> wait: let's test 500g sale from 2kg)
  const paneerItem = items.find(i => i.id === 'paneer');
  const exceedCheck = checkLineStock({ itemId: 'paneer', qty: 3, unit: 'kg' }, store.get().stock, paneerItem);
  assert.equal(exceedCheck.exceeds, true);

  // Sell 500 g paneer -> stock drops from 2000 g to 1500 g
  store.dispatch({
    type: 'SALE_ADD',
    payload: { lines: [{ itemId: 'paneer', rawName: 'paneer', qty: 500, unit: 'g', unitPricePaise: null, lineTotalPaise: null }] }
  });
  store.dispatch({ type: 'SALE_FINALIZE', payload: { gstPercent: 5, customer: 'Ravi', items } });
  assert.equal(store.get().stock.paneer.qty, 1500);
  assert.equal(formatStockEntry(store.get().stock.paneer), '1.5 kg');

  const sale = store.get().sales[0];
  assert.equal(sale.totalPaise, 21000); // 20000 + 5% GST = 21000
  const waBill = buildBillMessage(sale, { items });
  assert.match(waBill, /BL-1/);
  assert.ok(whatsappBillUrl(sale, { items }).startsWith('https://wa.me/?text='));

  const sumBeforeVoid = todaySalesSummary(store.get().sales, items);
  assert.equal(sumBeforeVoid.billCount, 1);
  assert.equal(sumBeforeVoid.totalPaise, 21000);
  assert.equal(sumBeforeVoid.topItem.itemId, 'paneer');

  // P1 soft-void keeps record, excludes from totals, and restores stock to 2000 g
  store.dispatch({ type: 'SALE_VOID', payload: { saleId: 'BL-1' } });
  assert.equal(store.get().sales.length, 1);
  assert.equal(store.get().sales[0].voided, true);
  assert.equal(store.get().stock.paneer.qty, 2000);

  const sumAfterVoid = todaySalesSummary(store.get().sales, items);
  assert.equal(sumAfterVoid.billCount, 0);
  assert.equal(sumAfterVoid.totalPaise, 0);

  // Speaker resolves cleanly in Node (no speechSynthesis)
  const spRes = await speak('2 kilo paneer', 'kn', '2 kilo paneer');
  assert.equal(spRes.usedFallback, false);
  void buildBill; void priceLine;
});
