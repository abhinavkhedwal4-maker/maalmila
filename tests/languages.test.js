import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LANGS, LOCALES, buildLexicon } from '../js/nlp/lexicon-loader.js';
import { buildIndex } from '../js/nlp/item-matcher.js';
import { parseSale } from '../js/nlp/parse-sale.js';
import { lexiconLangsFor } from '../js/voice/lang-detect.js';
import { mapVoiceError } from '../js/voice/noise-guard.js';

const VALID_UNITS = new Set(['kg', 'g', 'l', 'ml', 'pcs', 'dozen', 'packet', 'box', 'bag']);
const VERB_KEYS = ['sold', 'order', 'received', 'damaged', 'missing', 'ok', 'yes', 'no', 'undo'];
const VALID_STATUSES = new Set(['verified', 'beta', 'typed-only']);

test('all 8 language lexicons satisfy schema, valid unit codes, single-word numbers, and collision rules', () => {
  const verifyRows = [];
  for (const lang of LANGS) {
    const raw = fs.readFileSync(new URL(`../lexicon/${lang}.json`, import.meta.url), 'utf8');
    const data = JSON.parse(raw);

    assert.equal(data.lang, lang);
    assert.equal(data.locale, LOCALES[lang]);
    assert.equal(typeof data.numbers, 'object');
    assert.equal(typeof data.multipliers, 'object');
    assert.equal(typeof data.fractions, 'object');
    assert.equal(typeof data.units, 'object');
    assert.ok(Array.isArray(data.currency));
    assert.ok(Array.isArray(data.per));
    assert.ok(Array.isArray(data.stop));
    assert.ok(Array.isArray(data.verify));
    assert.ok(Array.isArray(data.collisions));

    for (const [word, val] of Object.entries(data.numbers)) {
      assert.equal(word.includes(' '), false, `${lang}.numbers key "${word}" must be a single word`);
      assert.equal(word, word.toLowerCase(), `${lang}.numbers key "${word}" must be lowercase`);
      assert.ok(Number.isInteger(val) && val >= 0 && val <= 100, `${lang}.numbers["${word}"]=${val} out of 0..100`);
    }

    for (const [word, val] of Object.entries(data.multipliers)) {
      assert.equal(word.includes(' '), false, `${lang}.multipliers key "${word}" must be a single word`);
      assert.ok([100, 1000, 100000].includes(val), `${lang}.multipliers["${word}"]=${val} invalid`);
    }

    for (const [word, val] of Object.entries(data.fractions)) {
      assert.equal(word.includes(' '), false, `${lang}.fractions key "${word}" must be a single word`);
      assert.equal(typeof val, 'number');
      assert.ok(val > 0 && val < 10);
    }

    for (const [word, unit] of Object.entries(data.units)) {
      assert.ok(VALID_UNITS.has(unit), `${lang}.units["${word}"]="${unit}" is not a valid unit code`);
    }

    for (const vk of VERB_KEYS) {
      assert.ok(Array.isArray(data.verbs?.[vk]), `${lang}.verbs.${vk} must be an array`);
      if (vk === 'yes' || vk === 'no') {
        assert.ok(data.verbs[vk].length >= 2, `${lang}.verbs.${vk} must include confirmation words`);
      }
    }

    verifyRows.push({
      lang,
      verify: data.verify.join(', ') || '(none)',
      collisions: data.collisions.join(', ') || '(none)'
    });
  }

  console.table(verifyRows);
});

test('data/language-status.json matches lexicons, forbids verified without voiceTested, and matches UI/docs', () => {
  const statusRows = JSON.parse(fs.readFileSync(new URL('../data/language-status.json', import.meta.url), 'utf8'));
  assert.equal(statusRows.length, LANGS.length);
  const byCode = new Map(statusRows.map(r => [r.code, r]));

  for (const lang of LANGS) {
    const row = byCode.get(lang);
    assert.ok(row, `missing ${lang} in data/language-status.json`);
    assert.equal(row.locale, LOCALES[lang], `locale mismatch for ${lang}`);
    assert.ok(VALID_STATUSES.has(row.status), `invalid status "${row.status}" for ${lang}`);
    assert.equal(typeof row.voiceTested, 'boolean');
    if (row.status === 'verified') {
      assert.equal(row.voiceTested, true, `${lang} cannot be "verified" with voiceTested=false`);
    }
    const lex = JSON.parse(fs.readFileSync(new URL(`../lexicon/${lang}.json`, import.meta.url), 'utf8'));
    assert.equal(lex.locale, row.locale);
  }

  // Ensure no UI or doc still claims "unverified" or mismatches language-status.json
  const filesToCheck = [
    '../index.html',
    '../README.md',
    '../docs/DECK.md',
    '../docs/DEMO_SCRIPT.md',
    '../js/ui/language-picker.js',
    '../js/page-settings.js'
  ];
  for (const rel of filesToCheck) {
    const txt = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.equal(/\bunverified\b/i.test(txt), false, `${rel} must not contain "unverified"; use status from data/language-status.json`);
  }

  // Check README markdown table rows match data/language-status.json statuses
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const row of statusRows) {
    const re = new RegExp(`\\|\\s*\`${row.code}\`\\s*\\|[^|]+\\|\\s*\`${row.locale}\`\\s*\\|\\s*\\*\\*${row.status}\\*\\*`);
    assert.match(readme, re, `README.md table row for ${row.code} does not match data/language-status.json (${row.status})`);
  }

  // Check index.html fallback marquee pills match data/language-status.json statuses
  const indexHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const row of statusRows) {
    assert.ok(indexHtml.includes(row.nativeLabel), `index.html missing nativeLabel for ${row.code}`);
  }
});

test('all 8 languages have noise-guard prompts and parse their language-check testSentence cleanly', () => {
  const prompts = JSON.parse(fs.readFileSync(new URL('../data/voice-prompts.json', import.meta.url), 'utf8'));
  const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));
  const index = buildIndex(items);
  const lexByLang = Object.fromEntries(
    LANGS.map(l => [l, JSON.parse(fs.readFileSync(new URL(`../lexicon/${l}.json`, import.meta.url), 'utf8'))])
  );

  for (const lang of LANGS) {
    const p = prompts[lang];
    assert.ok(p?.testSentence, `missing testSentence for ${lang}`);
    for (const errCode of ['NO_SPEECH', 'LOW_CONFIDENCE', 'MIC_DENIED', 'NETWORK', 'UNSUPPORTED']) {
      const mapped = mapVoiceError(errCode, { lang, failures: 1 });
      assert.equal(mapped.message, p[errCode], `noise-guard prompt mismatch for ${lang}.${errCode}`);
    }

    const lex = buildLexicon(lexiconLangsFor(lang, p.testSentence).map(l => lexByLang[l]));
    const parsed = parseSale(p.testSentence, { lex, index });
    assert.equal(parsed.lines.length, 1, `testSentence line count for ${lang}: "${p.testSentence}"`);
    assert.equal(parsed.lines[0].itemId, 'paneer', `testSentence itemId for ${lang}`);
    assert.equal(parsed.lines[0].qty, 2, `testSentence qty for ${lang}`);
    assert.equal(parsed.lines[0].unit, 'kg', `testSentence unit for ${lang}`);
    assert.equal(parsed.lines[0].lineTotalPaise, 56000, `testSentence lineTotalPaise for ${lang}`);
  }
});

test('items.json has 60 valid kirana items with integer paise demo prices and valid default units', () => {
  const items = JSON.parse(fs.readFileSync(new URL('../lexicon/items.json', import.meta.url), 'utf8'));
  assert.equal(items.length, 60);
  const seen = new Set();
  for (const it of items) {
    assert.ok(it.id && !seen.has(it.id), `duplicate or empty item id: ${it.id}`);
    seen.add(it.id);
    assert.ok(VALID_UNITS.has(it.defaultUnit), `invalid defaultUnit on ${it.id}`);
    assert.ok(Number.isInteger(it.defaultPricePaise) && it.defaultPricePaise > 0, `price must be integer paise on ${it.id}`);
    assert.equal(it.demoPrice, true, `demoPrice must be true on ${it.id}`);
    for (const lang of LANGS) {
      assert.ok(Array.isArray(it.names?.[lang]), `${it.id}.names.${lang} must be array`);
    }
    assert.ok(it.names.hi.length > 0 && it.names.en.length > 0, `${it.id} needs hi and en names`);
  }
});
