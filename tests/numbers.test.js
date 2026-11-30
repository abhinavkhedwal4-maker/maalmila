import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildLexicon } from '../js/nlp/lexicon-loader.js';
import { tokenize, toAsciiDigits, stripTrailingGiveVerbs } from '../js/nlp/normalize.js';
import { isNumberToken, parseNumber } from '../js/nlp/numbers.js';
import { parseUnit, convert, formatQty } from '../js/nlp/units.js';

const hi = JSON.parse(fs.readFileSync(new URL('../lexicon/hi.json', import.meta.url), 'utf8'));
const en = JSON.parse(fs.readFileSync(new URL('../lexicon/en.json', import.meta.url), 'utf8'));
const lex = buildLexicon([hi, en]);

test('Indic digits convert to ASCII', () => {
  assert.equal(toAsciiDigits('१२३४५'), '12345');
  assert.equal(toAsciiDigits('৮৫'), '85');
  assert.equal(toAsciiDigits('೪೨'), '42');
  assert.equal(toAsciiDigits('૩૦'), '30');
});

test('parseNumber handles digits, fractions, and compound Indian multipliers', () => {
  assert.deepEqual(parseNumber(tokenize('25'), 0, lex), { value: 25, start: 0, next: 1, kForm: false });
  assert.deepEqual(parseNumber(tokenize('1,200'), 0, lex), { value: 1200, start: 0, next: 1, kForm: false });
  assert.deepEqual(parseNumber(tokenize('1,00,000'), 0, lex), { value: 100000, start: 0, next: 1, kForm: false });
  assert.deepEqual(parseNumber(tokenize('dedh sau'), 0, lex), { value: 150, start: 0, next: 2, kForm: false });
  assert.deepEqual(parseNumber(tokenize('do hazaar paanch sau'), 0, lex), { value: 2500, start: 0, next: 4, kForm: false });
  assert.deepEqual(parseNumber(tokenize('do hazaar paanch sau pachaas'), 0, lex), { value: 2550, start: 0, next: 5, kForm: false });
  assert.deepEqual(parseNumber(tokenize('8k'), 0, lex), { value: 8000, start: 0, next: 1, kForm: true });
  assert.deepEqual(parseNumber(tokenize('saadhe teen'), 0, lex), { value: 3.5, start: 0, next: 2, kForm: false });
  assert.deepEqual(parseNumber(tokenize('paune do'), 0, lex), { value: 1.75, start: 0, next: 2, kForm: false });
  assert.deepEqual(parseNumber(tokenize('sawa sau'), 0, lex), { value: 125, start: 0, next: 2, kForm: false });
  assert.deepEqual(parseNumber(tokenize('twenty five'), 0, lex), { value: 25, start: 0, next: 2, kForm: false });
});

test('parseNumber keeps adjacent independent digit numbers separate', () => {
  const t = tokenize('20 18');
  assert.deepEqual(parseNumber(t, 0, lex), { value: 20, start: 0, next: 1, kForm: false });
  assert.deepEqual(parseNumber(t, 1, lex), { value: 18, start: 1, next: 2, kForm: false });
  assert.equal(isNumberToken('8k', lex), true);
  assert.equal(isNumberToken('paneer', lex), false);
});

test('stripTrailingGiveVerbs removes trailing give verbs only when not preceded by number', () => {
  assert.deepEqual(stripTrailingGiveVerbs(tokenize('2 kilo paneer do'), lex), ['2', 'kilo', 'paneer']);
  assert.deepEqual(stripTrailingGiveVerbs(tokenize('ek sau do'), lex), ['ek', 'sau', 'do']);
  assert.deepEqual(stripTrailingGiveVerbs(tokenize('20 tel packet bhejo dijiye'), lex), ['20', 'tel', 'packet']);
});

test('units parsing, conversion, and formatting', () => {
  assert.equal(parseUnit('kilo', lex), 'kg');
  assert.equal(parseUnit('bori', lex), 'bag');
  assert.equal(convert(500, 'g', 'kg'), 0.5);
  assert.equal(convert(2, 'l', 'ml'), 2000);
  assert.equal(convert(2, 'dozen', 'pcs'), 24);
  assert.equal(convert(2, 'packet', 'kg'), null);
  assert.equal(formatQty(1.5, 'kg'), '1.5 kg');
});
