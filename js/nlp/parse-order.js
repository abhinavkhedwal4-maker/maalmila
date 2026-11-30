import { tokenize, stripTrailingGiveVerbs } from './normalize.js';
import { parseNumber } from './numbers.js';
import { parseUnit } from './units.js';
import { matchAt } from './item-matcher.js';

function capitalizeWords(words) {
  return words
    .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .filter(Boolean)
    .join(' ');
}

function isLexStopOrVerb(w, lex) {
  if (!w) return false;
  if (lex.stop?.includes(w) || lex.per?.includes(w) || lex.currency?.includes(w)) return true;
  if (parseUnit(w, lex)) return true;
  return Object.values(lex.verbs || {}).some(arr => arr.includes(w));
}

/**
 * Parse a spoken or typed supplier purchase order.
 * Extracts optional leading supplier name, item lines (matched or rawName), quantities, units, and warnings.
 * @param {string} text
 * @param {{ lex: object, index: object }} ctx
 * @returns {{ supplier: string | null, lines: Array<{ itemId: string | null, rawName: string, qty: number, unit: string | null }>, warnings: Array<object> }}
 */
export function parseOrder(text, { lex, index }) {
  const t = stripTrailingGiveVerbs(tokenize(text), lex);
  const warnings = [];
  if (!t.length) {
    return { supplier: null, lines: [], warnings: [{ code: 'NO_ITEM' }] };
  }

  const nums = [];
  for (let i = 0; i < t.length;) {
    const n = parseNumber(t, i, lex);
    if (n) {
      nums.push(n);
      i = n.next;
    } else {
      i++;
    }
  }

  const numIdx = new Set();
  nums.forEach(n => {
    for (let j = n.start; j < n.next; j++) numIdx.add(j);
  });

  const ments = [];
  for (let i = 0; i < t.length;) {
    if (numIdx.has(i)) {
      i++;
      continue;
    }
    const m = matchAt(t, i, index);
    if (m && (!m.fuzzy || !isLexStopOrVerb(t[i], lex))) {
      ments.push(m);
      i = m.end;
    } else {
      i++;
    }
  }

  // Supplier = leading words before the first number or item, minus stop/order words
  const firstBoundary = Math.min(
    nums.length ? nums[0].start : t.length,
    ments.length ? ments[0].start : t.length
  );
  const supplierWords = [];
  for (let i = 0; i < firstBoundary; i++) {
    if (!isLexStopOrVerb(t[i], lex)) supplierWords.push(t[i]);
  }
  const supplier = supplierWords.length ? capitalizeWords(supplierWords) : null;

  const lines = [];
  const usedNums = new Set();
  const usedTokens = new Set();
  for (let i = 0; i < firstBoundary; i++) usedTokens.add(i);

  const takeNum = pred => {
    const n = nums.find(x => !usedNums.has(x) && pred(x));
    if (n) {
      usedNums.add(n);
      for (let j = n.start; j < n.next; j++) usedTokens.add(j);
    }
    return n;
  };

  ments.forEach((m, k) => {
    const end = k + 1 < ments.length ? ments[k + 1].start : t.length;
    const at = lines.length;
    for (let j = m.start; j < m.end; j++) usedTokens.add(j);

    const q = takeNum(n => n.next === m.start || (n.next + 1 === m.start && parseUnit(t[n.next], lex)))
      || takeNum(n => n.start >= m.end && n.start <= m.end + 1 && n.start < end);

    const line = {
      itemId: m.itemId,
      rawName: t.slice(m.start, m.end).join(' '),
      qty: 1,
      unit: null
    };

    if (q) {
      const unitAfterQty = parseUnit(t[q.next], lex);
      const unitAfterItem = !unitAfterQty && m.end < end ? parseUnit(t[m.end], lex) : null;
      line.unit = unitAfterQty || unitAfterItem || null;
      if (unitAfterQty) usedTokens.add(q.next);
      else if (unitAfterItem) usedTokens.add(m.end);
      line.qty = q.kForm ? q.value / 1000 : q.value;
      if (q.kForm) {
        warnings.push({ code: 'AMBIGUOUS_K', line: at, asQty: q.value / 1000, asRupees: q.value });
      }
    } else {
      warnings.push({ code: 'NO_QTY', line: at });
    }

    if (m.fuzzy) warnings.push({ code: 'FUZZY_ITEM', line: at });
    lines.push(line);
  });

  // Handle unknown items associated with leftover numbers
  for (const n of nums) {
    if (usedNums.has(n)) continue;
    let pos = n.next;
    let unit = parseUnit(t[pos], lex);
    if (unit) pos++;

    const rawWords = [];
    while (pos < t.length && !usedTokens.has(pos) && !numIdx.has(pos)) {
      const u = parseUnit(t[pos], lex);
      if (u && !unit) {
        unit = u;
        pos++;
        continue;
      }
      if (!isLexStopOrVerb(t[pos], lex)) {
        rawWords.push(t[pos]);
      } else if (rawWords.length > 0 && lex.stop?.includes(t[pos])) {
        break;
      }
      pos++;
    }

    if (rawWords.length > 0) {
      usedNums.add(n);
      const at = lines.length;
      lines.push({
        itemId: null,
        rawName: rawWords.join(' '),
        qty: n.kForm ? n.value / 1000 : n.value,
        unit: unit || null
      });
      if (n.kForm) {
        warnings.push({ code: 'AMBIGUOUS_K', line: at, asQty: n.value / 1000, asRupees: n.value });
      }
      warnings.push({ code: 'UNKNOWN_ITEM', line: at, rawName: rawWords.join(' ') });
    } else {
      warnings.push({ code: 'NUMBER_WITHOUT_ITEM', value: n.value });
    }
  }

  if (!lines.length) {
    warnings.push({ code: 'NO_ITEM' });
  }

  return { supplier, lines, warnings };
}
