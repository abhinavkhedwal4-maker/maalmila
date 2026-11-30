import { tokenize, stripTrailingGiveVerbs } from './normalize.js';
import { parseNumber } from './numbers.js';
import { parseUnit } from './units.js';
import { matchAt, buildIndex } from './item-matcher.js';

const ALL_REST_WORDS = new Set([
  'baaki', 'baki', 'sab', 'sabi', 'sabhi', 'rest', 'remaining', 'all', 'everything',
  'बाकी', 'सब', 'सभी', 'ella', 'ellam', 'anni', 'sagle', 'shob', 'badha',
  'ಎಲ್ಲಾ', 'ಅన్నీ', 'எல்லாம்', 'सगळे', 'সব', 'બધા'
]);

function isWordIn(w, list) {
  return !!w && Array.isArray(list) && list.includes(w);
}

function buildOrderAwareIndex(index, orderLines) {
  const extra = [];
  for (const ol of orderLines || []) {
    if (!ol.itemId && ol.rawName) {
      extra.push({ id: `raw:${ol.rawName}`, names: { raw: [ol.rawName] } });
    }
  }
  if (!extra.length) return index;
  const combined = new Map(index.map);
  let max = index.max;
  const exIdx = buildIndex(extra);
  for (const [k, v] of exIdx.map) {
    if (!combined.has(k)) combined.set(k, v);
  }
  max = Math.max(max, exIdx.max);
  return { map: combined, max, items: index.items };
}

function resolveOrderLine(match, t, orderLines) {
  if (match.itemId.startsWith('raw:')) {
    const rawName = match.itemId.slice(4);
    return { itemId: null, rawName };
  }
  const byId = (orderLines || []).find(o => o.itemId === match.itemId);
  return {
    itemId: match.itemId,
    rawName: byId?.rawName || t.slice(match.start, match.end).join(' ')
  };
}

/**
 * Parse a delivery receipt utterance against the catalog and open order lines.
 * Supports "tel 18 aaye ek packet damaged baaki sab theek", "20 mein se 18 aaye",
 * damaged with 2 numbers [received, damaged], damaged with 1 number & no item (last item),
 * and ok words for full receipt.
 * @param {string} text
 * @param {{ lex: object, index: object, orderLines?: Array<object> }} ctx
 * @returns {{ lines: Array<{ itemId: string | null, rawName: string, received: number | null, damaged: number }>, allOk: boolean, warnings: Array<object> }}
 */
export function parseReceipt(text, { lex, index, orderLines = [] }) {
  const t = stripTrailingGiveVerbs(tokenize(text), lex);
  const warnings = [];
  if (!t.length) {
    return { lines: [], allOk: false, warnings: [{ code: 'NO_ITEM' }] };
  }

  const effIndex = buildOrderAwareIndex(index, orderLines);
  const isLexWord = w => !!w && (
    !!parseUnit(w, lex) || lex.stop?.includes(w) || lex.currency?.includes(w)
    || lex.per?.includes(w) || Object.values(lex.verbs || {}).some(a => a.includes(w))
  );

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
    const m = matchAt(t, i, effIndex);
    if (m && (!m.fuzzy || !isLexWord(t[i]))) {
      ments.push(m);
      i = m.end;
    } else {
      i++;
    }
  }

  const isDamaged = w => isWordIn(w, lex.verbs?.damaged);
  const isOk = w => isWordIn(w, lex.verbs?.ok);
  const isReceived = w => isWordIn(w, lex.verbs?.received);

  // Detect "baaki sab theek" / "rest all ok" / "sab theek"
  let allOk = false;
  let allOkStart = t.length;
  for (let i = 0; i < t.length; i++) {
    if (ALL_REST_WORDS.has(t[i])) {
      for (let j = i; j < Math.min(t.length, i + 4); j++) {
        if (isOk(t[j])) {
          allOk = true;
          allOkStart = Math.min(allOkStart, i);
          break;
        }
      }
    }
  }

  const linesByKey = new Map();
  const orderedLines = [];
  const upsertLine = (itemId, rawName, received, damaged, inferFullOnDamage = false) => {
    const key = itemId || rawName;
    const existing = linesByKey.get(key);
    if (existing) {
      if (received !== null) existing.received = received;
      if (damaged) existing.damaged = (existing.damaged || 0) + damaged;
      return existing;
    }
    let effReceived = received;
    if (effReceived === null && inferFullOnDamage) {
      const ord = (orderLines || []).find(o => (itemId ? o.itemId === itemId : o.rawName === rawName));
      effReceived = ord ? ord.qty : null;
    }
    const entry = { itemId, rawName, received: effReceived, damaged };
    linesByKey.set(key, entry);
    orderedLines.push(entry);
    return entry;
  };

  if (!ments.length) {
    if (!allOk) warnings.push({ code: 'NO_ITEM' });
    return { lines: [], allOk, warnings };
  }

  // Segment tokens cleanly:
  // If a number immediately precedes an item (e.g. "18 tel aaye 10 chawal aaye 14 sabun aaye ek kharab"),
  // that number belongs to the item, NOT the previous item's trailing segment!
  const itemSegs = ments.map((m, k) => {
    const prevEnd = k > 0 ? ments[k - 1].end : 0;
    let segStart = m.start;
    // Check if there is a number (and optional unit) immediately before m.start
    const leadNum = nums.find(n =>
      n.start >= prevEnd
      && (n.next === m.start || (n.next + 1 === m.start && parseUnit(t[n.next], lex)))
    );
    if (leadNum && k === 0) segStart = 0;
    else if (leadNum) segStart = leadNum.start;
    return { m, segStart };
  });

  itemSegs.forEach((seg, k) => {
    const m = seg.m;
    const nextStart = k + 1 < itemSegs.length ? itemSegs[k + 1].segStart : Math.min(t.length, allOkStart);
    const segStart = seg.segStart;
    const { itemId, rawName } = resolveOrderLine(m, t, orderLines);

    const segNums = nums.filter(n => n.start >= segStart && n.next <= nextStart);
    const segWords = t.slice(segStart, nextStart);
    const hasDmg = segWords.some(isDamaged);
    const hasOk = segWords.some(isOk);
    const hasRecv = segWords.some(isReceived);

    // Split out trailing standalone "number [unit] damaged" clause (e.g. "tel 18 aaye ek packet damaged")
    let mainNums = segNums;
    let trailingDamage = 0;
    if (hasDmg && segNums.length >= 2) {
      const dmgIdx = segWords.findIndex(isDamaged) + segStart;
      const beforeRecv = segWords.findIndex(isReceived);
      const recvAbs = beforeRecv >= 0 ? beforeRecv + segStart : -1;
      const afterRecvNums = recvAbs >= 0 ? segNums.filter(n => n.start > recvAbs && n.start < dmgIdx) : [];
      if (recvAbs >= 0 && afterRecvNums.length === 1) {
        trailingDamage = afterRecvNums[0].kForm ? afterRecvNums[0].value / 1000 : afterRecvNums[0].value;
        mainNums = segNums.filter(n => n !== afterRecvNums[0]);
      }
    }

    let received = null;
    let damaged = trailingDamage;
    let inferFullOnDamage = false;

    const valOf = n => (n.kForm ? n.value / 1000 : n.value);

    if (mainNums.length === 0) {
      if (hasOk) {
        const ord = (orderLines || []).find(o => (itemId ? o.itemId === itemId : o.rawName === rawName));
        if (ord) {
          received = ord.qty;
        } else {
          warnings.push({ code: 'NO_QTY', itemId, rawName });
        }
      } else {
        warnings.push({ code: 'NO_QTY', itemId, rawName });
      }
    } else if (mainNums.length === 1) {
      const v = valOf(mainNums[0]);
      if (hasDmg && !hasRecv && trailingDamage === 0) {
        damaged = v;
        inferFullOnDamage = true;
      } else {
        received = v;
      }
    } else {
      // Two or more numbers in this item segment:
      // - If damaged verb present (and no "mein se" / received after first), [received, damaged]
      // - Otherwise ("20 mein se 18 aaye"), last number wins!
      if (hasDmg && !segWords.includes('mein') && !segWords.includes('में')) {
        received = valOf(mainNums[0]);
        damaged = valOf(mainNums[1]);
      } else {
        received = valOf(mainNums[mainNums.length - 1]);
      }
    }

    if (m.fuzzy) warnings.push({ code: 'FUZZY_ITEM', itemId, rawName });
    upsertLine(itemId, rawName, received, damaged, inferFullOnDamage);
  });

  // Check if there is a trailing damaged clause after allOkStart or unhandled damage
  // (e.g. if allOk was at end and something after it, unlikely, or if damage came before allOk without item)
  const lastSegEnd = itemSegs[itemSegs.length - 1].segStart;
  if (allOk && allOkStart < t.length) {
    // Check if there was a standalone damage clause between last item and allOk that wasn't inside segWords
    // Already included because nextStart for last item is min(t.length, allOkStart)!
    void lastSegEnd;
  }

  return { lines: orderedLines, allOk, warnings };
}
