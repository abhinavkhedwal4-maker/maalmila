import { normalizeWord, toAsciiDigits } from './normalize.js';

// Prefix modifiers for Indian fractional idioms:
// sawa X = X + 0.25 (or 1.25 * M), saadhe X = X + 0.5 (or 1.5 * M), paune X = X - 0.25 (or 0.75 * M)
const PREFIX_OFFSETS = new Map([
  ['sawa', 0.25], ['sava', 0.25], ['savva', 0.25], ['sowa', 0.25],
  ['सवा', 0.25], ['ಸವಾ', 0.25], ['సవా', 0.25], ['சவா', 0.25], ['সোয়া', 0.25], ['સવા', 0.25],
  ['saadhe', 0.5], ['sadhe', 0.5], ['saade', 0.5], ['sare', 0.5],
  ['साढ़े', 0.5], ['साढे', 0.5], ['साडे', 0.5], ['সাড়ে', 0.5], ['સાડા', 0.5], ['સાઢા', 0.5],
  ['paune', -0.25], ['pavne', -0.25], ['paavane', -0.25], ['pona', -0.25], ['poune', -0.25],
  ['पौने', -0.25], ['ಪೌನೆ', -0.25], ['পৌনে', -0.25], ['પોણા', -0.25], ['પૌને', -0.25]
]);

function readAtom(token, lex) {
  if (!token) return null;
  const w = toAsciiDigits(normalizeWord(token));
  const km = /^(\d+(?:\.\d+)?)k$/i.exec(w);
  if (km) return { val: parseFloat(km[1]) * 1000, isDigit: true, kind: 'k', kForm: true };
  if (/^\d+(?:\.\d+)?$/.test(w)) return { val: parseFloat(w), isDigit: true, kind: 'num', kForm: false };
  if (lex && Object.hasOwn(lex.numbers || {}, w)) {
    return { val: lex.numbers[w], isDigit: false, kind: 'num', kForm: false };
  }
  if (lex && Object.hasOwn(lex.multipliers || {}, w)) {
    return { val: lex.multipliers[w], isDigit: false, kind: 'mult', kForm: false };
  }
  if (lex && Object.hasOwn(lex.fractions || {}, w)) {
    return { val: lex.fractions[w], isDigit: false, kind: 'frac', kForm: false };
  }
  return null;
}

/**
 * Return true if a single token represents a digit, k-form, number word, multiplier, or fraction.
 * @param {string} token
 * @param {object} [lex]
 * @returns {boolean}
 */
export function isNumberToken(token, lex) {
  if (!token) return false;
  const w = toAsciiDigits(normalizeWord(token));
  if (PREFIX_OFFSETS.has(w)) return true;
  return readAtom(token, lex) !== null;
}

/**
 * Parse a number (digits, k-form like "8k", Indian number words, fractions, and compound multipliers)
 * starting at token index `i`.
 * @param {string[]} tokens
 * @param {number} i
 * @param {object} [lex]
 * @returns {{ value: number, start: number, next: number, kForm: boolean } | null}
 */
export function parseNumber(tokens, i, lex) {
  if (!tokens || i < 0 || i >= tokens.length) return null;
  const w0 = toAsciiDigits(normalizeWord(tokens[i]));
  let pos = i;
  let total = 0;
  let current = 0;
  let lastMult = Infinity;

  // Handle k-form immediately as a single token ("8k", "2.5k")
  const first = readAtom(tokens[pos], lex);
  if (first?.kForm) {
    return { value: first.val, start: i, next: i + 1, kForm: true };
  }

  // Handle Indian prefix idioms ("saadhe teen", "paune do", "sawa sau", "saadhe teen sau")
  if (PREFIX_OFFSETS.has(w0)) {
    const off = PREFIX_OFFSETS.get(w0);
    const nextA = readAtom(tokens[i + 1], lex);
    if (nextA && nextA.kind === 'mult') {
      total = (1 + off) * nextA.val;
      lastMult = nextA.val;
      pos = i + 2;
    } else if (nextA && nextA.kind === 'num' && !nextA.kForm && nextA.val >= 1 && nextA.val < 100) {
      current = nextA.val + off;
      pos = i + 2;
    } else if (lex && Object.hasOwn(lex.fractions || {}, w0)) {
      return { value: lex.fractions[w0], start: i, next: i + 1, kForm: false };
    } else {
      return null;
    }
  } else {
    if (!first) return null;
    pos++;
    if (first.kind === 'mult') {
      total = first.val;
      lastMult = first.val;
    } else {
      current = first.val;
      // Word tens + ones ("twenty five", "ippattu aidu")
      if (!first.isDigit && first.kind === 'num' && current >= 20 && current < 100 && current % 10 === 0) {
        const nextA = readAtom(tokens[pos], lex);
        if (nextA && !nextA.isDigit && nextA.kind === 'num' && nextA.val >= 1 && nextA.val <= 9) {
          current += nextA.val;
          pos++;
        }
      }
    }
  }

  while (pos < tokens.length) {
    const a = readAtom(tokens[pos], lex);
    if (!a || a.kForm) break;

    if (a.kind === 'mult') {
      if (current > 0 && current < a.val) {
        total += current * a.val;
        current = 0;
        lastMult = a.val;
        pos++;
      } else if (current === 0 && total > 0 && a.val < lastMult) {
        total += a.val;
        lastMult = a.val;
        pos++;
      } else {
        break;
      }
    } else if (current === 0 && total > 0 && (a.kind === 'num' || a.kind === 'frac') && a.val < lastMult) {
      current = a.val;
      pos++;
      if (!a.isDigit && a.kind === 'num' && current >= 20 && current < 100 && current % 10 === 0) {
        const nextA = readAtom(tokens[pos], lex);
        if (nextA && !nextA.isDigit && nextA.kind === 'num' && nextA.val >= 1 && nextA.val <= 9) {
          current += nextA.val;
          pos++;
        }
      }
    } else {
      break;
    }
  }

  return { value: total + current, start: i, next: pos, kForm: false };
}
