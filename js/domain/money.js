export { formatINR } from './billing.js';

/**
 * Convert rupees (number or numeric string) to integer paise. Returns null if invalid.
 * @param {number | string} rupees
 * @returns {number | null}
 */
export function toPaise(rupees) {
  const n = typeof rupees === 'number' ? rupees : Number(String(rupees ?? '').trim());
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/**
 * Convert integer paise to rupees number for display inputs.
 * @param {number} paise
 * @returns {number}
 */
export function fromPaise(paise) {
  return Math.round(paise || 0) / 100;
}

/**
 * Sum integer paise values safely.
 * @param {...number} values
 * @returns {number}
 */
export function addPaise(...values) {
  return values.reduce((sum, v) => sum + (Number.isInteger(v) ? v : Math.round(v || 0)), 0);
}

/**
 * Compute GST in integer paise from subtotalPaise and gstPercent.
 * @param {number} subtotalPaise
 * @param {number} gstPercent
 * @returns {number}
 */
export function calcGstPaise(subtotalPaise, gstPercent = 0) {
  return Math.round((subtotalPaise || 0) * (gstPercent || 0) / 100);
}
