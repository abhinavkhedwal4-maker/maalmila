import { tokenize, stripTrailingGiveVerbs } from './normalize.js';
import { parseNumber } from './numbers.js';
import { parseUnit } from './units.js';
import { matchAt } from './item-matcher.js';

const CLAUSE_CONJ = new Set(['aur', 'and', 'tatha', 'evam', 'or', 'और', 'तथा', 'आणि', 'mattu', 'mariyu', 'matrum', 'ar', 'ane']);
const GIVE_COLLISION_WORDS = new Set(['do', 'दो']);

// "8K paneer do kilo paneer" -> 2 lines + AMBIGUOUS_K warning (ask: 8 kilo or ₹8,000?)
export function parseSale(text, { lex, index }) {
  const t = stripTrailingGiveVerbs(tokenize(text), lex);
  const warnings = [];
  const lines = [];
  const nums = [];
  const ments = [];
  const isCur = w => !!w && (w === 'rs' || w === '₹' || lex.currency.includes(w));
  const isLexWord = w => !!w && (
    isCur(w) || !!parseUnit(w, lex) || lex.stop.includes(w)
    || lex.per.includes(w) || Object.values(lex.verbs || {}).some(a => a.includes(w))
  );

  for (let i = 0; i < t.length;) {
    const n = parseNumber(t, i, lex);
    if (n) { nums.push(n); i = n.next; } else i++;
  }
  const numIdx = new Set();
  nums.forEach(n => { for (let j = n.start; j < n.next; j++) numIdx.add(j); });

  for (let i = 0; i < t.length;) {
    if (numIdx.has(i)) { i++; continue; }
    const m = matchAt(t, i, index);
    if (m && (!m.fuzzy || !isLexWord(t[i]))) { ments.push(m); i = m.end; } else i++;
  }

  nums.forEach(n => {
    n.price = isCur(t[n.next]) || isCur(t[n.start - 1]);
  });

  const used = new Set();
  const usedTokens = new Set();
  const take = f => {
    const n = nums.find(x => !x.price && !used.has(x) && f(x));
    if (n) {
      used.add(n);
      for (let j = n.start; j < n.next; j++) usedTokens.add(j);
    }
    return n;
  };

  ments.forEach((m, k) => {
    const end = k + 1 < ments.length ? ments[k + 1].start : t.length;
    const at = lines.length;
    for (let j = m.start; j < m.end; j++) usedTokens.add(j);

    const q = take(n => n.next === m.start || (n.next + 1 === m.start && parseUnit(t[n.next], lex)))
      || take(n => n.start >= m.end && n.start <= m.end + 1 && n.start < end && (!GIVE_COLLISION_WORDS.has(t[n.start]) || !!parseUnit(t[n.next], lex)));

    const line = {
      itemId: m.itemId,
      rawName: t.slice(m.start, m.end).join(' '),
      qty: 1,
      unit: null,
      unitPricePaise: null,
      lineTotalPaise: null
    };

    if (q) {
      const uAfterQ = parseUnit(t[q.next], lex);
      const uAfterM = !uAfterQ && q.next === m.start && m.end < end ? parseUnit(t[m.end], lex) : null;
      line.unit = uAfterQ || uAfterM || null;
      if (uAfterQ) usedTokens.add(q.next);
      else if (uAfterM) usedTokens.add(m.end);
      line.qty = q.kForm ? q.value / 1000 : q.value;
      if (q.kForm) warnings.push({ code: 'AMBIGUOUS_K', line: at, asQty: q.value / 1000, asRupees: q.value });
    } else {
      warnings.push({ code: 'NO_QTY', line: at });
    }

    const p = nums.find(x =>
      !used.has(x)
      && x.start >= m.end
      && x.start < end
      && !(GIVE_COLLISION_WORDS.has(t[x.start]) && !x.price && (q || CLAUSE_CONJ.has(t[x.next])))
      && (x.price || !(x.next === end || parseUnit(t[x.next], lex)))
    );
    if (p) {
      used.add(p);
      for (let j = p.start; j < p.next; j++) usedTokens.add(j);
      const a = t[p.next + (isCur(t[p.next]) ? 1 : 0)];
      const paise = Math.round(p.value * 100);
      if (parseUnit(a, lex) || lex.per.includes(a)) line.unitPricePaise = paise;
      else line.lineTotalPaise = paise;
    }

    if (m.fuzzy) warnings.push({ code: 'FUZZY_ITEM', line: at });
    lines.push(line);
  });

  // Extract unknown items when leftover unused quantity numbers accompany unknown words
  for (const n of nums) {
    if (used.has(n) || n.price) continue;
    let pos = n.next;
    let unit = parseUnit(t[pos], lex);
    if (unit) pos++;

    const rawWords = [];
    while (pos < t.length && !usedTokens.has(pos) && !numIdx.has(pos)) {
      const w = t[pos];
      if (CLAUSE_CONJ.has(w)) break;
      const u = parseUnit(w, lex);
      if (u && !unit) { unit = u; pos++; continue; }
      if (isCur(w)) break;
      if (!isLexWord(w)) {
        rawWords.push(w);
      } else if (rawWords.length > 0) {
        break;
      }
      pos++;
    }

    if (rawWords.length > 0) {
      used.add(n);
      const at = lines.length;
      const rawName = rawWords.join(' ');
      let unitPricePaise = null;
      let lineTotalPaise = null;
      const priceNum = nums.find(x => !used.has(x) && x.start >= pos && (x.price || x.start === pos));
      if (priceNum) {
        used.add(priceNum);
        const paise = Math.round(priceNum.value * 100);
        const afterP = t[priceNum.next + (isCur(t[priceNum.next]) ? 1 : 0)];
        if (parseUnit(afterP, lex) || lex.per.includes(afterP)) unitPricePaise = paise;
        else lineTotalPaise = paise;
      }
      const qty = n.kForm ? n.value / 1000 : n.value;
      lines.push({ itemId: null, rawName, qty, unit: unit || null, unitPricePaise, lineTotalPaise });
      if (n.kForm) warnings.push({ code: 'AMBIGUOUS_K', line: at, asQty: n.value / 1000, asRupees: n.value });
      warnings.push({ code: 'UNKNOWN_ITEM', line: at, rawName });
    }
  }

  if (!lines.length) warnings.push({ code: 'NO_ITEM' });
  return { lines, warnings };
}
