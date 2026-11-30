const SCRIPT_RANGES = [
  ['devanagari', 0x0900, 0x097f],
  ['bn', 0x0980, 0x09ff],
  ['gu', 0x0a80, 0x0aff],
  ['ta', 0x0b80, 0x0bff],
  ['te', 0x0c00, 0x0c7f],
  ['kn', 0x0c80, 0x0cff]
];

/**
 * Detect the dominant Indic script in `text`, falling back to `selectedLang` for Latin text.
 * Devanagari maps to 'mr' when `selectedLang === 'mr'`, otherwise 'hi'.
 * @param {string} text
 * @param {string} [selectedLang='hi']
 * @returns {string}
 */
export function detectScriptLang(text, selectedLang = 'hi') {
  const counts = new Map();
  for (const ch of String(text || '')) {
    const cp = ch.codePointAt(0);
    for (const [id, lo, hi] of SCRIPT_RANGES) {
      if (cp >= lo && cp <= hi) {
        counts.set(id, (counts.get(id) || 0) + 1);
        break;
      }
    }
  }
  let best = null;
  let bestCount = 0;
  for (const [id, count] of counts) {
    if (count > bestCount) {
      best = id;
      bestCount = count;
    }
  }
  if (best === 'devanagari') return selectedLang === 'mr' ? 'mr' : 'hi';
  if (best) return best;
  return selectedLang === 'auto' ? 'hi' : selectedLang;
}

/**
 * Return the ordered deduplicated list of lexicons to merge: ONLY [effectiveLang, 'en', 'hi'].
 * Never merges all eight languages at once to avoid cross-language number collisions.
 * @param {string} selectedLang
 * @param {string} [transcript='']
 * @returns {string[]}
 */
export function lexiconLangsFor(selectedLang, transcript = '') {
  const primary = selectedLang === 'auto'
    ? detectScriptLang(transcript, 'hi')
    : detectScriptLang(transcript, selectedLang || 'hi');
  return [...new Set([primary, 'en', 'hi'])];
}
