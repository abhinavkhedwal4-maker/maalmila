const BASES = [0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66]; // Indic digit blocks

const DEFAULT_GIVE_VERBS = new Set([
  'do', 'dena', 'dijiye', 'dejiye', 'de', 'bhejo', 'bhejna', 'bhejiye',
  'chahiye', 'chahie', 'mangwao', 'mangwana', 'mangwaiye',
  'दो', 'देना', 'दीजिये', 'दीजिए', 'दे', 'भेजो', 'भेजना', 'भेजिये',
  'चाहिए', 'मंगवाओ', 'मंगवाना'
]);

const AMBIGUOUS_NUMBER_VERBS = new Set(['do', 'दो']);

/**
 * Normalize a single token: NFC Unicode, lowercase, strip zero-width chars, trim.
 * @param {string} w
 * @returns {string}
 */
export const normalizeWord = w => String(w).normalize('NFC').toLowerCase().replace(/[\u200b-\u200d\ufeff]/g, '').trim();

/**
 * Convert Indic script digits (Devanagari, Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Telugu, Kannada, Malayalam) to ASCII 0-9.
 * @param {string} s
 * @returns {string}
 */
export function toAsciiDigits(s) {
  return [...s].map(ch => {
    const c = ch.codePointAt(0);
    const b = BASES.find(x => c >= x && c <= x + 9);
    return b === undefined ? ch : String(c - b);
  }).join('');
}

/**
 * Tokenize voice or typed text into normalized lowercase words and numbers.
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  return toAsciiDigits(normalizeWord(text || ''))
    .replace(/₹/g, ' ₹ ')
    .replace(/(\d),(?=\d{2,3}(?:,\d{3})*\b)/g, '$1') // 1,200 & 1,00,000 -> 1200 & 100000
    .replace(/(\d)(?=(?!k\b)\p{L})/gu, '$1 ')          // 2kg -> 2 kg, but keep 8k
    .replace(/[^\p{L}\p{M}\p{N}\s.₹]/gu, ' ')
    .replace(/(^|\s)\.+|\.+(?=\s|$)/g, ' ')
    .split(/\s+/).filter(Boolean);
}

function isNumLikeToken(w, lex) {
  if (!w) return false;
  const a = toAsciiDigits(normalizeWord(w));
  if (/^\d+(?:\.\d+)?k?$/i.test(a)) return true;
  if (!lex) return false;
  return Object.hasOwn(lex.numbers || {}, a)
    || Object.hasOwn(lex.multipliers || {}, a)
    || Object.hasOwn(lex.fractions || {}, a);
}

/**
 * Strip trailing give/order verbs ("do", "dena", "dijiye", "bhejo", "chahiye", "mangwao",
 * plus lex.verbs.order) when the previous token is NOT a number.
 * Keeps standalone "do" (single token) so a direct reply of "2" is preserved.
 * @param {string[]} tokens
 * @param {object} [lex]
 * @returns {string[]}
 */
export function stripTrailingGiveVerbs(tokens, lex) {
  const out = [...tokens];
  const give = new Set(DEFAULT_GIVE_VERBS);
  for (const w of lex?.verbs?.order || []) give.add(normalizeWord(w));
  while (out.length > 0) {
    const last = out[out.length - 1];
    if (!give.has(last)) break;
    const prev = out.length >= 2 ? out[out.length - 2] : null;
    if (AMBIGUOUS_NUMBER_VERBS.has(last) && out.length < 2) break;
    if (isNumLikeToken(prev, lex)) break;
    out.pop();
  }
  return out;
}
