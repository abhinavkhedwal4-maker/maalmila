import { convert, formatQty, toBase } from '../nlp/units.js';
import { itemDisplayName } from './catalog.js';

function localDateKey(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Compute today's non-void sales summary: totalPaise, billCount, and topItem.
 * @param {Array<object>} sales
 * @param {Array<object>} [items=[]]
 * @param {number} [nowMs=Date.now()]
 * @returns {{ totalPaise: number, billCount: number, topItem: { itemId: string | null, name: string, totalPaise: number, count: number } | null }}
 */
export function todaySalesSummary(sales = [], items = [], nowMs = Date.now()) {
  const today = localDateKey(nowMs);
  const active = sales.filter(s => !s.voided && localDateKey(s.ts || nowMs) === today);
  const totalPaise = active.reduce((sum, s) => sum + (s.totalPaise || 0), 0);

  const byItem = new Map();
  for (const s of active) {
    for (const l of s.lines || []) {
      const key = l.itemId || l.rawName || 'item';
      const it = items.find(x => x.id === l.itemId);
      const name = l.rawName || itemDisplayName(it, 'hi') || key;
      const prev = byItem.get(key) || { itemId: l.itemId || null, name, totalPaise: 0, count: 0 };
      prev.totalPaise += l.totalPaise || 0;
      prev.count += 1;
      byItem.set(key, prev);
    }
  }

  let topItem = null;
  for (const entry of byItem.values()) {
    if (!topItem || entry.totalPaise > topItem.totalPaise) topItem = entry;
  }

  return { totalPaise, billCount: active.length, topItem };
}

/**
 * Format stock for an item in display units (e.g. converting base g -> kg when >= 1000 g).
 * @param {{ qty: number, unit: string } | undefined} entry
 * @returns {string}
 */
export function formatStockEntry(entry) {
  if (!entry) return '—';
  if (entry.unit === 'g' && entry.qty >= 1000) return formatQty(entry.qty / 1000, 'kg');
  if (entry.unit === 'ml' && entry.qty >= 1000) return formatQty(entry.qty / 1000, 'l');
  return formatQty(entry.qty, entry.unit);
}

/**
 * Check whether `line` exceeds available `stock[line.itemId]` or is low stock.
 * Never blocks billing; returns advisory status only.
 * @param {object} line
 * @param {Record<string, { qty: number, unit: string }>} [stock={}]
 * @param {object | undefined} item
 * @returns {{ hasStock: boolean, availableText: string, exceeds: boolean, lowStock: boolean }}
 */
export function checkLineStock(line, stock = {}, item = undefined) {
  const entry = line?.itemId ? stock[line.itemId] : null;
  if (!entry) return { hasStock: false, availableText: '', exceeds: false, lowStock: false };

  const lineUnit = line.unit || item?.defaultUnit || entry.unit;
  const lineBase = toBase({ qty: line.qty || 0, unit: lineUnit });
  const compatible = lineBase.unit === entry.unit;
  const needed = compatible ? lineBase.qty : convert(line.qty || 0, lineUnit, entry.unit);
  const exceeds = needed != null && needed > entry.qty;
  const lowThreshold = entry.unit === 'g' || entry.unit === 'ml' ? 2000 : 3;
  const lowStock = entry.qty <= lowThreshold;

  return {
    hasStock: true,
    availableText: formatStockEntry(entry),
    exceeds,
    lowStock
  };
}
