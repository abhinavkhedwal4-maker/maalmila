import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LANGS, buildLexicon } from '../js/nlp/lexicon-loader.js';
import { buildIndex } from '../js/nlp/item-matcher.js';
import { parseReceipt } from '../js/nlp/parse-receipt.js';
import { parseAck } from '../js/nlp/parse-ack.js';
import { lexiconLangsFor } from '../js/voice/lang-detect.js';
import { toPaise, fromPaise, addPaise, calcGstPaise } from '../js/domain/money.js';
import { buildClaimMessage, whatsappClaimUrl } from '../js/domain/claims.js';
import { renderBillHtml, renderClaimHtml, escapeHtml } from '../js/domain/invoice-render.js';
import { openOrder, orderById } from '../js/domain/orders.js';

const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));
const index = buildIndex(items);
const lexByLang = {};
for (const code of LANGS) {
  lexByLang[code] = JSON.parse(fs.readFileSync(new URL(`../lexicon/${code}.json`, import.meta.url), 'utf8'));
}
const getLex = (lang, text = '') => buildLexicon(lexiconLangsFor(lang, text).map(l => lexByLang[l]));

const poLines = [
  { itemId: 'cooking_oil', rawName: 'tel', qty: 20, unit: 'packet' },
  { itemId: 'rice', rawName: 'chawal', qty: 10, unit: 'bag' },
  { itemId: 'soap', rawName: 'sabun', qty: 15, unit: 'box' },
  { itemId: null, rawName: 'haldiram bhujia', qty: 5, unit: 'packet' }
];

test('parseReceipt handles 8+ Hindi/Hinglish/English delivery cases accurately', () => {
  const hiLex = getLex('hi');
  const enLex = getLex('en');

  const r1 = parseReceipt('tel 18 aaye ek packet damaged baaki sab theek', { lex: hiLex, index, orderLines: poLines });
  assert.equal(r1.allOk, true);
  assert.deepEqual(r1.lines, [{ itemId: 'cooking_oil', rawName: 'tel', received: 18, damaged: 1 }]);

  const r2 = parseReceipt('18 tel aaye 10 chawal aaye 14 sabun aaye ek kharab', { lex: hiLex, index, orderLines: poLines });
  assert.equal(r2.allOk, false);
  assert.deepEqual(r2.lines, [
    { itemId: 'cooking_oil', rawName: 'tel', received: 18, damaged: 0 },
    { itemId: 'rice', rawName: 'chawal', received: 10, damaged: 0 },
    { itemId: 'soap', rawName: 'sabun', received: 14, damaged: 1 }
  ]);

  const r3 = parseReceipt('tel 20 mein se 18 aaye', { lex: hiLex, index, orderLines: poLines });
  assert.deepEqual(r3.lines, [{ itemId: 'cooking_oil', rawName: 'tel', received: 18, damaged: 0 }]);

  const r4 = parseReceipt('tel 18 2 kharab', { lex: hiLex, index, orderLines: poLines });
  assert.deepEqual(r4.lines, [{ itemId: 'cooking_oil', rawName: 'tel', received: 18, damaged: 2 }]);

  const r5 = parseReceipt('chawal poora aaya', { lex: hiLex, index, orderLines: poLines });
  assert.deepEqual(r5.lines, [{ itemId: 'rice', rawName: 'chawal', received: 10, damaged: 0 }]);

  const r6 = parseReceipt('sab theek hai', { lex: hiLex, index, orderLines: poLines });
  assert.equal(r6.allOk, true);
  assert.equal(r6.lines.length, 0);

  const r7 = parseReceipt('received 18 oil 1 damaged rest all ok', { lex: enLex, index, orderLines: poLines });
  assert.equal(r7.allOk, true);
  assert.deepEqual(r7.lines[0], { itemId: 'cooking_oil', rawName: 'tel', received: 18, damaged: 1 });

  const r8 = parseReceipt('haldiram bhujia 4 aaya ek kharab', { lex: hiLex, index, orderLines: poLines });
  assert.deepEqual(r8.lines[0], { itemId: null, rawName: 'haldiram bhujia', received: 4, damaged: 1 });
});

test('parseReceipt supports 2 sentences each for kn, te, ta, mr, bn, gu', () => {
  const cases = [
    ['kn', 'enne 18 bandide', 'cooking_oil', 18, 0],
    ['kn', 'akki sari bandide', 'rice', 10, 0],
    ['te', 'noone 17 vachindi', 'cooking_oil', 17, 0],
    ['te', 'biyyam sare vachayi', 'rice', 10, 0],
    ['ta', 'ennai 19 vandhuchu', 'cooking_oil', 19, 0],
    ['ta', 'arisi sari', 'rice', 10, 0],
    ['mr', 'tel 16 aale', 'cooking_oil', 16, 0],
    ['mr', 'tandul purna aale', 'rice', 10, 0],
    ['bn', 'tel 18 esheche', 'cooking_oil', 18, 0],
    ['bn', 'chal thik', 'rice', 10, 0],
    ['gu', 'tel 15 aavya', 'cooking_oil', 15, 0],
    ['gu', 'chokha barabar', 'rice', 10, 0]
  ];
  for (const [lang, text, itemId, recv, dmg] of cases) {
    const res = parseReceipt(text, { lex: getLex(lang, text), index, orderLines: poLines });
    assert.equal(res.lines[0].itemId, itemId, `[${lang}] ${text}`);
    assert.equal(res.lines[0].received, recv, `[${lang}] ${text}`);
    assert.equal(res.lines[0].damaged, dmg, `[${lang}] ${text}`);
  }
});

test('parseReceipt edge cases: empty input, duplicates, numbers without items, items without numbers, mixed scripts', () => {
  const hiLex = getLex('hi');

  const empty = parseReceipt('', { lex: hiLex, index, orderLines: poLines });
  assert.equal(empty.lines.length, 0);
  assert.ok(empty.warnings.some(w => w.code === 'NO_ITEM'));

  const dup = parseReceipt('tel 18 aaye tel 1 kharab', { lex: hiLex, index, orderLines: poLines });
  assert.equal(dup.lines.length, 1);
  assert.equal(dup.lines[0].received, 18);
  assert.equal(dup.lines[0].damaged, 1);

  const numOnly = parseReceipt('18 2', { lex: hiLex, index, orderLines: poLines });
  assert.equal(numOnly.lines.length, 0);
  assert.ok(numOnly.warnings.some(w => w.code === 'NO_ITEM'));

  const itemNoNum = parseReceipt('chawal aaya', { lex: hiLex, index, orderLines: poLines });
  assert.equal(itemNoNum.lines[0].received, null);
  assert.ok(itemNoNum.warnings.some(w => w.code === 'NO_QTY'));

  const mixed = parseReceipt('तेल १८ aaye और चावल poora', { lex: hiLex, index, orderLines: poLines });
  assert.equal(mixed.lines[0].received, 18);
  assert.equal(mixed.lines[1].received, 10);
});

test('parseAck and Phase 2 domain helpers (money, orders, claims, invoice-render)', () => {
  const hiLex = getLex('hi');
  assert.equal(parseAck('haan theek hai manzoor', { lex: hiLex }), 'Accepted');
  assert.equal(parseAck('nahi galat hai dispute', { lex: hiLex }), 'Disputed');
  assert.equal(parseAck('hello', { lex: hiLex }), null);

  assert.equal(toPaise('45.50'), 4550);
  assert.equal(fromPaise(4550), 45.5);
  assert.equal(addPaise(100, 250), 350);
  assert.equal(calcGstPaise(10000, 5), 500);

  const orders = [{ id: 'PO-2', status: 'Complete' }, { id: 'PO-1', status: 'Partial' }];
  assert.equal(openOrder(orders)?.id, 'PO-1');
  assert.equal(orderById(orders, 'PO-2')?.status, 'Complete');

  const claim = {
    id: 'CL-1',
    orderId: 'PO-1',
    supplier: 'Sharma <Script>',
    status: 'Sent',
    lines: [{ itemId: 'cooking_oil', name: 'tel', missing: 2, damaged: 1 }]
  };
  const msg = buildClaimMessage(claim, items);
  assert.match(msg, /CL-1/);
  assert.match(msg, /2 kam/);
  const wa = whatsappClaimUrl(claim, items);
  assert.ok(wa.startsWith('https://wa.me/?text='));

  const html = renderClaimHtml(claim, items);
  assert.equal(html.includes('<Script>'), false);
  assert.ok(html.includes('&lt;Script&gt;'));
  assert.equal(escapeHtml('"<a&b>"'), '&quot;&lt;a&amp;b&gt;&quot;');

  const billHtml = renderBillHtml({
    lines: [{ itemId: 'paneer', rawName: 'paneer', qty: 2, unit: 'kg', unitPricePaise: 40000, totalPaise: 80000 }],
    subtotalPaise: 80000,
    gstPaise: 0,
    totalPaise: 80000
  }, { id: 'BL-1', customer: 'Ravi <Test>', items });
  assert.ok(billHtml.includes('BL-1'));
  assert.ok(billHtml.includes('Ravi &lt;Test&gt;'));
});
