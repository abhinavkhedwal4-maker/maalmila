import { itemDisplayName } from './catalog.js';

/**
 * Build a clear, bilingual WhatsApp-ready claim text for a supplier claim.
 * @param {object} claim
 * @param {Array<object>} [items=[]]
 * @returns {string}
 */
export function buildClaimMessage(claim, items = []) {
  if (!claim) return '';
  const header = `MaalMila Claim ${claim.id} (${claim.orderId}) — ${claim.supplier || 'Supplier'}`;
  const rows = (claim.lines || []).map(l => {
    const it = items.find(x => x.id === l.itemId);
    const label = l.name || itemDisplayName(it, 'hi') || l.itemId || 'Item';
    const parts = [];
    if (l.missing > 0) parts.push(`${l.missing} kam (missing)`);
    if (l.damaged > 0) parts.push(`${l.damaged} kharab (damaged)`);
    return `• ${label}: ${parts.join(', ')}`;
  });
  const footer = 'Kripya credit note / replacement confirm karein. — MaalMila';
  return [header, ...rows, footer].join('\n');
}

/**
 * Build a wa.me WhatsApp share URL with encoded claim text.
 * @param {object} claim
 * @param {Array<object>} [items=[]]
 * @param {string} [phone='']
 * @returns {string}
 */
export function whatsappClaimUrl(claim, items = [], phone = '') {
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  const msg = encodeURIComponent(buildClaimMessage(claim, items));
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
}
