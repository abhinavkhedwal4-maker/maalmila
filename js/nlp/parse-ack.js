import { tokenize } from './normalize.js';

const EXTRA_ACCEPT = ['accept', 'accepted', 'agree', 'agreed', 'manzoor', 'manjur', 'swikar', 'मंजूर', 'स्वीकार'];
const EXTRA_DISPUTE = ['dispute', 'disputed', 'reject', 'rejected', 'wrong', 'galat', 'mana', 'inkar', 'गलत', 'अस्वीकार', 'मना'];

/**
 * Parse a supplier acknowledgement reply ("Accepted" | "Disputed" | null).
 * @param {string} text
 * @param {{ lex: object }} ctx
 * @returns {'Accepted' | 'Disputed' | null}
 */
export function parseAck(text, { lex }) {
  const t = tokenize(text);
  if (!t.length) return null;

  const noSet = new Set([...(lex?.verbs?.no || []), ...EXTRA_DISPUTE]);
  const yesSet = new Set([...(lex?.verbs?.yes || []), ...(lex?.verbs?.ok || []), ...EXTRA_ACCEPT]);

  for (const w of t) {
    if (noSet.has(w)) return 'Disputed';
  }
  for (const w of t) {
    if (yesSet.has(w)) return 'Accepted';
  }
  return null;
}
