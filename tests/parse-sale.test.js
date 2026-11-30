import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LANGS, LOCALES, buildLexicon } from '../js/nlp/lexicon-loader.js';
import { buildIndex, matchAt } from '../js/nlp/item-matcher.js';
import { parseSale } from '../js/nlp/parse-sale.js';
import { lexiconLangsFor } from '../js/voice/lang-detect.js';

const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));
const fixtures = JSON.parse(fs.readFileSync(new URL('./fixtures/sentences.json', import.meta.url), 'utf8'));
const index = buildIndex(items);

const lexByLang = {};
for (const code of LANGS) {
  lexByLang[code] = JSON.parse(fs.readFileSync(new URL(`../lexicon/${code}.json`, import.meta.url), 'utf8'));
}

test('item matching supports multi-word exact and 1-typo fuzzy matching', () => {
  assert.equal(matchAt(['sarso', 'tel'], 0, index)?.itemId, 'mustard_oil');
  const fuzzy = matchAt(['panner'], 0, index);
  assert.equal(fuzzy?.itemId, 'paneer');
  assert.equal(fuzzy?.fuzzy, true);
});

test('parseSale handles "2 kilo paneer do" as qty 2 and "8K paneer do kilo paneer" with AMBIGUOUS_K', () => {
  const lex = buildLexicon([lexByLang.hi, lexByLang.en]);
  const r1 = parseSale('2 kilo paneer do', { lex, index });
  assert.equal(r1.lines.length, 1);
  assert.equal(r1.lines[0].itemId, 'paneer');
  assert.equal(r1.lines[0].qty, 2);
  assert.equal(r1.lines[0].unit, 'kg');

  const r2 = parseSale('8K paneer do kilo paneer', { lex, index });
  assert.equal(r2.lines.length, 2);
  assert.equal(r2.lines[0].qty, 8);
  assert.equal(r2.lines[1].qty, 2);
  assert.equal(r2.lines[1].unit, 'kg');
  assert.ok(r2.warnings.some(w => w.code === 'AMBIGUOUS_K' && w.asQty === 8 && w.asRupees === 8000));
});

test('parseSale passes all 80 sentence fixtures across all 8 languages', () => {
  assert.equal(fixtures.length, 80);
  for (const fx of fixtures) {
    const langs = lexiconLangsFor(fx.lang, fx.text);
    const lex = buildLexicon(langs.map(l => lexByLang[l]).filter(Boolean));
    const res = parseSale(fx.text, { lex, index });
    assert.equal(res.lines.length, fx.expect.lines.length, `line count mismatch for [${fx.lang}] "${fx.text}"`);
    fx.expect.lines.forEach((exp, idx) => {
      const got = res.lines[idx];
      assert.equal(got.itemId, exp.itemId, `itemId mismatch on [${fx.lang}] "${fx.text}" [${idx}]`);
      assert.equal(got.qty, exp.qty, `qty mismatch on [${fx.lang}] "${fx.text}" [${idx}]`);
      assert.equal(got.unit, exp.unit, `unit mismatch on [${fx.lang}] "${fx.text}" [${idx}]`);
      if (exp.unitPricePaise !== undefined) {
        assert.equal(got.unitPricePaise, exp.unitPricePaise, `unitPricePaise mismatch on [${fx.lang}] "${fx.text}"`);
      }
      if (exp.lineTotalPaise !== undefined) {
        assert.equal(got.lineTotalPaise, exp.lineTotalPaise, `lineTotalPaise mismatch on [${fx.lang}] "${fx.text}"`);
      }
    });
    const gotCodes = res.warnings.map(w => w.code);
    assert.deepEqual(gotCodes, fx.expect.warnings, `warnings mismatch on [${fx.lang}] "${fx.text}"`);
  }
});

test('lexiconLangsFor merges only [effective, en, hi] and detects Indic scripts in auto mode', () => {
  assert.deepEqual(lexiconLangsFor('kn', 'eradu kilo'), ['kn', 'en', 'hi']);
  assert.deepEqual(lexiconLangsFor('auto', 'दो किलो पनीर'), ['hi', 'en']);
  assert.deepEqual(lexiconLangsFor('auto', 'ದೋ ಕಿಲೋ'), ['kn', 'en', 'hi']);
  assert.deepEqual(lexiconLangsFor('auto', 'రెండు కిలో'), ['te', 'en', 'hi']);
  assert.deepEqual(lexiconLangsFor('auto', 'இரண்டு கிலோ'), ['ta', 'en', 'hi']);
  assert.deepEqual(lexiconLangsFor('auto', 'দুই কিলো'), ['bn', 'en', 'hi']);
  assert.deepEqual(lexiconLangsFor('auto', 'બે કિલો'), ['gu', 'en', 'hi']);
});
