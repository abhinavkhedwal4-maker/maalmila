import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LANGS, buildLexicon } from '../js/nlp/lexicon-loader.js';
import { buildIndex } from '../js/nlp/item-matcher.js';
import { parseOrder } from '../js/nlp/parse-order.js';
import { lexiconLangsFor } from '../js/voice/lang-detect.js';

const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));
const index = buildIndex(items);
const lexByLang = {};
for (const code of LANGS) {
  lexByLang[code] = JSON.parse(fs.readFileSync(new URL(`../lexicon/${code}.json`, import.meta.url), 'utf8'));
}
const getLex = (lang, text = '') => buildLexicon(lexiconLangsFor(lang, text).map(l => lexByLang[l]));

test('parseOrder handles 8+ Hindi/Hinglish/English sentences accurately', () => {
  const hiLex = getLex('hi');
  const enLex = getLex('en');

  const o1 = parseOrder('Sharma Traders 20 tel packet 10 chawal bori 15 sabun box', { lex: hiLex, index });
  assert.equal(o1.supplier, 'Sharma Traders');
  assert.equal(o1.lines.length, 3);
  assert.deepEqual(o1.lines[0], { itemId: 'cooking_oil', rawName: 'tel', qty: 20, unit: 'packet' });
  assert.deepEqual(o1.lines[1], { itemId: 'rice', rawName: 'chawal', qty: 10, unit: 'bag' });
  assert.deepEqual(o1.lines[2], { itemId: 'soap', rawName: 'sabun', qty: 15, unit: 'box' });

  const o2 = parseOrder('20 tel packet bhejo', { lex: hiLex, index });
  assert.equal(o2.supplier, null);
  assert.deepEqual(o2.lines[0], { itemId: 'cooking_oil', rawName: 'tel', qty: 20, unit: 'packet' });

  const o3 = parseOrder('paneer 2 kilo do', { lex: hiLex, index });
  assert.equal(o3.supplier, null);
  assert.deepEqual(o3.lines[0], { itemId: 'paneer', rawName: 'paneer', qty: 2, unit: 'kg' });

  const o4 = parseOrder('Gupta Wholesale se 5 bori atta aur 2 dabba ghee mangwao', { lex: hiLex, index });
  assert.equal(o4.supplier, 'Gupta Wholesale');
  assert.equal(o4.lines[0].itemId, 'atta');
  assert.equal(o4.lines[0].qty, 5);
  assert.equal(o4.lines[0].unit, 'bag');
  assert.equal(o4.lines[1].itemId, 'ghee');
  assert.equal(o4.lines[1].qty, 2);
  assert.equal(o4.lines[1].unit, 'box');

  const o5 = parseOrder('Metro Cash 8k paneer', { lex: enLex, index });
  assert.equal(o5.supplier, 'Metro Cash');
  assert.equal(o5.lines[0].qty, 8);
  assert.ok(o5.warnings.some(w => w.code === 'AMBIGUOUS_K'));

  const o6 = parseOrder('please send 12 dozen eggs and 25 kg sugar', { lex: enLex, index });
  assert.equal(o6.supplier, null);
  assert.equal(o6.lines[0].itemId, 'eggs');
  assert.equal(o6.lines[0].qty, 12);
  assert.equal(o6.lines[0].unit, 'dozen');
  assert.equal(o6.lines[1].itemId, 'sugar');
  assert.equal(o6.lines[1].qty, 25);

  const o7 = parseOrder('Patel Distributors 50 packet maggi aur 30 biscuit', { lex: hiLex, index });
  assert.equal(o7.supplier, 'Patel Distributors');
  assert.equal(o7.lines[0].itemId, 'noodles');
  assert.equal(o7.lines[0].qty, 50);
  assert.equal(o7.lines[1].itemId, 'biscuits');
  assert.equal(o7.lines[1].qty, 30);

  const o8 = parseOrder('२५ किलो चावल और १० किलो चीनी भेजो', { lex: hiLex, index });
  assert.equal(o8.lines[0].itemId, 'rice');
  assert.equal(o8.lines[0].qty, 25);
  assert.equal(o8.lines[1].itemId, 'sugar');
  assert.equal(o8.lines[1].qty, 10);
});

test('parseOrder supports 2 sentences each for kn, te, ta, mr, bn, gu', () => {
  const cases = [
    ['kn', 'Lakshmi Stores 10 kilo akki mattu 5 liter haalu kodi', 'Lakshmi Stores', 'rice', 10],
    ['kn', 'eradu dabba tuppa kalisi', null, 'ghee', 2],
    ['te', 'Srinivas Traders 20 kilo biyyam pampandi', 'Srinivas Traders', 'rice', 20],
    ['te', 'aidu kilo chakkera ivvandi', null, 'sugar', 5],
    ['ta', 'Murugan Agency 15 kilo arisi anuppunga', 'Murugan Agency', 'rice', 15],
    ['ta', 'moonu liter ennai kodunga', null, 'cooking_oil', 3],
    ['mr', 'Deshmukh Agencies 10 kilo tandul pathva', 'Deshmukh Agencies', 'rice', 10],
    ['mr', 'don kilo sakhar dya', null, 'sugar', 2],
    ['bn', 'Bose Enterprise 25 kilo chal pathan', 'Bose Enterprise', 'rice', 25],
    ['bn', 'panch liter tel din', null, 'cooking_oil', 5],
    ['gu', 'Shah Traders 20 kilo chokha moklo', 'Shah Traders', 'rice', 20],
    ['gu', 'be dabba ghee aapo', null, 'ghee', 2]
  ];
  for (const [lang, text, sup, firstItem, firstQty] of cases) {
    const res = parseOrder(text, { lex: getLex(lang, text), index });
    assert.equal(res.supplier, sup, `supplier mismatch for [${lang}] ${text}`);
    assert.equal(res.lines[0].itemId, firstItem, `item mismatch for [${lang}] ${text}`);
    assert.equal(res.lines[0].qty, firstQty, `qty mismatch for [${lang}] ${text}`);
  }
});

test('parseOrder edge cases: empty input, unknown items, numbers without items, items without numbers, mixed scripts', () => {
  const hiLex = getLex('hi');

  const empty = parseOrder('   ', { lex: hiLex, index });
  assert.equal(empty.lines.length, 0);
  assert.ok(empty.warnings.some(w => w.code === 'NO_ITEM'));

  const unk = parseOrder('Sharma Traders 5 haldiram bhujia packet', { lex: hiLex, index });
  assert.equal(unk.supplier, 'Sharma Traders');
  assert.equal(unk.lines.length, 1);
  assert.equal(unk.lines[0].itemId, null);
  assert.equal(unk.lines[0].rawName, 'haldiram bhujia');
  assert.equal(unk.lines[0].qty, 5);
  assert.equal(unk.lines[0].unit, 'packet');
  assert.ok(unk.warnings.some(w => w.code === 'UNKNOWN_ITEM'));

  const numOnly = parseOrder('20', { lex: hiLex, index });
  assert.equal(numOnly.lines.length, 0);
  assert.ok(numOnly.warnings.some(w => w.code === 'NUMBER_WITHOUT_ITEM'));

  const itemOnly = parseOrder('paneer aur tel', { lex: hiLex, index });
  assert.equal(itemOnly.lines.length, 2);
  assert.equal(itemOnly.lines[0].qty, 1);
  assert.ok(itemOnly.warnings.some(w => w.code === 'NO_QTY'));

  const mixed = parseOrder('Sharma Traders २ kilo पनीर aur 5 biscuit', { lex: hiLex, index });
  assert.equal(mixed.supplier, 'Sharma Traders');
  assert.equal(mixed.lines[0].itemId, 'paneer');
  assert.equal(mixed.lines[0].qty, 2);
  assert.equal(mixed.lines[1].itemId, 'biscuits');
  assert.equal(mixed.lines[1].qty, 5);
});
