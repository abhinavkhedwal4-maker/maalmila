import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildLexicon } from '../js/nlp/lexicon-loader.js';
import { mapVoiceError, createNoiseGuard } from '../js/voice/noise-guard.js';
import { classifyYesNo, confirm } from '../js/voice/confirm-loop.js';
import { emitVoice, onVoice } from '../js/voice/voice-bus.js';

const hi = JSON.parse(fs.readFileSync(new URL('../lexicon/hi.json', import.meta.url), 'utf8'));
const en = JSON.parse(fs.readFileSync(new URL('../lexicon/en.json', import.meta.url), 'utf8'));
const lex = buildLexicon([hi, en]);

test('noise-guard maps all error codes and escalates after 2 failures', () => {
  const e1 = mapVoiceError('NO_SPEECH', { lang: 'hi', failures: 1 });
  assert.match(e1.message, /Mujhe kuch sunai nahi diya/);
  assert.equal(e1.suggestFallback, false);

  const e2 = mapVoiceError('LOW_CONFIDENCE', { lang: 'hi', failures: 1 });
  assert.match(e2.message, /Thoda shor hai/);

  const guard = createNoiseGuard();
  guard.recordError('NO_SPEECH', { lang: 'hi' });
  const second = guard.recordError('LOW_CONFIDENCE', { lang: 'hi' });
  assert.equal(second.suggestFallback, true);
  assert.match(second.message, /bhasha badlein|type/i);

  const unsup = mapVoiceError('UNSUPPORTED', { lang: 'en', failures: 1 });
  assert.equal(unsup.switchToTyped, true);
});

test('confirm-loop classifies yes/no/unclear and resolves via mock recognizer', async () => {
  assert.equal(classifyYesNo('haan pakka karo', lex), 'yes');
  assert.equal(classifyYesNo('nahi galat hai', lex), 'no');
  assert.equal(classifyYesNo('nahi theek', lex), 'no'); // negation wins over ok
  assert.equal(classifyYesNo('paneer', lex), 'unclear');

  const resYes = await confirm({
    text: 'Save karein?',
    lex,
    speaker: { speak: async () => {} },
    recognizer: { listen: async () => ({ text: 'haan ji', confidence: 0.9, lang: 'hi' }), stop() {} }
  });
  assert.equal(resYes, 'yes');

  const resErr = await confirm({
    text: 'Save karein?',
    lex,
    speaker: { speak: async () => {} },
    recognizer: { listen: async () => ({ error: 'NO_SPEECH', text: '' }), stop() {} }
  });
  assert.equal(resErr, 'unclear');
});

test('voice-bus dispatches and unsubscribes events', () => {
  const received = [];
  const off = onVoice('voice:final', e => received.push(e.detail));
  emitVoice('voice:final', { text: '2 kilo paneer', confidence: 0.95 });
  off();
  emitVoice('voice:final', { text: 'ignored', confidence: 0.95 });
  assert.deepEqual(received, [{ text: '2 kilo paneer', confidence: 0.95 }]);
});
