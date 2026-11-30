import { tokenize, stripTrailingGiveVerbs } from './normalize.js';
import { parseNumber } from './numbers.js';
import { parseUnit } from './units.js';
import { matchAt } from './item-matcher.js';

const ORDINALS = new Map([
  ['pehla', 0], ['pahla', 0], ['pehli', 0], ['pahli', 0], ['first', 0], ['1st', 0], ['पहला', 0], ['पहली', 0],
  ['doosra', 1], ['dusra', 1], ['doosri', 1], ['dusri', 1], ['second', 1], ['2nd', 1], ['दूसरा', 1], ['दूसरी', 1],
  ['teesra', 2], ['tisra', 2], ['teesri', 2], ['tisri', 2], ['third', 2], ['3rd', 2], ['तीसरा', 2], ['तीसरी', 2],
  ['chautha', 3], ['chauthi', 3], ['fourth', 3], ['4th', 3], ['चौथा', 3],
  ['paanchva', 4], ['panchva', 4], ['fifth', 4], ['5th', 4], ['पांचवा', 4],
  ['aakhri', 999], ['akhri', 999], ['last', 999], ['pichhla', 999], ['pichla', 999], ['आखिरी', 999]
]);

const CORRECTION_WORDS = new Set(['kar', 'kardo', 'karo', 'badlo', 'change', 'update', 'set', 'make', 'कर', 'करो', 'बदलो']);
const PRICE_WORDS = new Set(['price', 'rate', 'bhav', 'daam', 'dam', 'kimat', 'rupaye', 'rs', 'भाव', 'दाम', 'रेट', 'कीमत']);
const REMOVE_WORDS = new Set(['hatao', 'hatado', 'nikalo', 'delete', 'remove', 'mitao', 'cancel', 'undo', 'हटाओ', 'निकालो', 'मिटाओ']);

function resolveOrdinalIndex(tokens, draftLines) {
  for (const w of tokens) {
    if (ORDINALS.has(w)) {
      const idx = ORDINALS.get(w);
      return idx === 999 ? draftLines.length - 1 : idx;
    }
  }
  return -1;
}

function findItemInDraft(tokens, index, draftLines) {
  for (let i = 0; i < tokens.length;) {
    const m = matchAt(tokens, i, index);
    if (m) {
      const idx = draftLines.findLastIndex(l => l.itemId === m.itemId);
      if (idx >= 0) return { idx, m };
      i = m.end;
    } else {
      i++;
    }
  }
  // Fallback: match rawName of unknown lines
  for (let li = draftLines.length - 1; li >= 0; li--) {
    const raw = (draftLines[li].rawName || '').toLowerCase();
    if (raw && tokens.join(' ').includes(raw)) return { idx: li, m: null };
  }
  return { idx: -1, m: null };
}

/**
 * Parse Bol-Bill voice commands: corrections ("paneer 3 kilo kar do", "doosra wala hatao",
 * "price 560 kar do", "undo", "pura bill cancel"), finalize ("bill banao", "done"),
 * customer name ("customer Ramesh"), and voice queries ("aaj ki bikri kitni hui?",
 * "paneer kitna bacha hai?"). Returns null if the utterance is a normal item-addition line.
 * @param {string} text
 * @param {{ lex: object, index: object, draftLines?: Array<object> }} ctx
 * @returns {object | null}
 */
export function parseBillCommand(text, { lex, index, draftLines = [] }) {
  const t = stripTrailingGiveVerbs(tokenize(text), lex);
  if (!t.length) return null;
  const joined = t.join(' ');

  // 1. Cancel whole bill
  if (
    /\b(pura|saara|sara|poora|full|all|whole)\b.*\b(cancel|clear|hatao|mitao)\b/.test(joined)
    || /\b(bill)\s+(cancel|clear)\b/.test(joined)
    || joined === 'cancel all'
  ) {
    return { type: 'CANCEL_ALL' };
  }

  // 2. Finalize bill
  if (
    /^(bill banao|bill bnao|bill save|bill save karo|bill finalize|pakka bill|done|finalize|complete bill|बिल बनाओ)$/.test(joined)
    || /\b(bill banao|bill save karo|finalize bill)\b/.test(joined)
  ) {
    return { type: 'FINALIZE' };
  }

  // 3. Today's sales query (P1)
  if (
    /\b(bikri|sale|sales)\b/.test(joined) && /\b(aaj|today|kitni|kitna|total|hui)\b/.test(joined)
    || /\b(aaj ka total|today total|aaj kitna becha)\b/.test(joined)
  ) {
    return { type: 'QUERY_TODAY_SALES' };
  }

  // 4. Stock query (P2)
  if (/\b(bacha|bache|bachi|stock|left|remaining)\b/.test(joined)) {
    for (let i = 0; i < t.length;) {
      const m = matchAt(t, i, index);
      if (m) return { type: 'QUERY_STOCK', itemId: m.itemId, rawName: t.slice(m.start, m.end).join(' ') };
      i++;
    }
    return { type: 'QUERY_STOCK', itemId: null, rawName: null };
  }

  // 5. Customer name
  const custMatch = /^(?:customer|grahak|naam|name)\s+(.+)$/.exec(joined);
  if (custMatch) {
    const cust = custMatch[1].split(' ').map(w => w ? w[0].toUpperCase() + w.slice(1) : '').join(' ');
    return { type: 'SET_CUSTOMER', customer: cust };
  }

  // 6. Undo last line (short command)
  const undoSet = new Set([...(lex?.verbs?.undo || []), 'undo', 'hatao']);
  if (t.length <= 2 && t.some(w => undoSet.has(w)) && resolveOrdinalIndex(t, draftLines) < 0) {
    return { type: 'UNDO' };
  }

  // 7. Remove specific line (ordinal or named item + remove verb)
  if (t.some(w => REMOVE_WORDS.has(w))) {
    const ordIdx = resolveOrdinalIndex(t, draftLines);
    if (ordIdx >= 0 && ordIdx < draftLines.length) {
      return { type: 'REMOVE_LINE', index: ordIdx };
    }
    const { idx } = findItemInDraft(t, index, draftLines);
    if (idx >= 0) return { type: 'REMOVE_LINE', index: idx };
    if (t.includes('last') || t.includes('aakhri') || t.includes('akhri')) {
      return { type: 'REMOVE_LINE', index: draftLines.length - 1 };
    }
  }

  // 8. Edit price ("price 560 kar do", "paneer ka price 560 kar do", "rate 280")
  if (t.some(w => PRICE_WORDS.has(w)) && (t.some(w => CORRECTION_WORDS.has(w)) || t[0] === 'price' || t[0] === 'rate')) {
    const nums = [];
    for (let i = 0; i < t.length;) {
      const n = parseNumber(t, i, lex);
      if (n) { nums.push(n); i = n.next; } else i++;
    }
    if (nums.length) {
      const lastNum = nums[nums.length - 1];
      const paise = Math.round(lastNum.value * 100);
      const ordIdx = resolveOrdinalIndex(t, draftLines);
      const { idx: itemIdx } = findItemInDraft(t, index, draftLines);
      const targetIdx = ordIdx >= 0 ? ordIdx : (itemIdx >= 0 ? itemIdx : draftLines.length - 1);
      if (targetIdx >= 0 && targetIdx < draftLines.length) {
        const isTotal = t.includes('total') || t.includes('kul');
        return {
          type: 'UPDATE_PRICE',
          index: targetIdx,
          unitPricePaise: isTotal ? null : paise,
          lineTotalPaise: isTotal ? paise : null,
          valuePaise: paise
        };
      }
    }
  }

  // 9. Edit quantity ("paneer 3 kilo kar do", "doosra 5 packet karo")
  if (t.some(w => CORRECTION_WORDS.has(w))) {
    const ordIdx = resolveOrdinalIndex(t, draftLines);
    const { idx: itemIdx, m } = findItemInDraft(t, index, draftLines);
    const targetIdx = ordIdx >= 0 ? ordIdx : itemIdx;
    if (targetIdx >= 0 && targetIdx < draftLines.length) {
      for (let i = 0; i < t.length;) {
        // Skip the item tokens themselves
        if (m && i >= m.start && i < m.end) { i = m.end; continue; }
        const n = parseNumber(t, i, lex);
        if (n) {
          const unit = parseUnit(t[n.next], lex) || draftLines[targetIdx].unit || null;
          return {
            type: 'UPDATE_QTY',
            index: targetIdx,
            qty: n.kForm ? n.value / 1000 : n.value,
            unit
          };
        }
        i++;
      }
    }
  }

  return null;
}
