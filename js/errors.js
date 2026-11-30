/**
 * Shared human-friendly messages for parser warnings and voice errors.
 */
export const WARNING_LABELS = {
  AMBIGUOUS_K: {
    hi: w => `"${w.asQty}k" ka matlab: ${w.asQty} kilo ya ₹${w.asRupees}?`,
    en: w => `Clarify "${w.asQty}k": ${w.asQty} kg or ₹${w.asRupees}?`
  },
  NO_QTY: {
    hi: () => 'Matra (quantity) nahi mili — kripya check karein.',
    en: () => 'Quantity missing — please verify.'
  },
  NO_ITEM: {
    hi: () => 'Koi saman samajh nahi aaya. Saman ka naam aur matra bolein ya type karein.',
    en: () => 'No item recognized. Speak or type item name and quantity.'
  },
  UNKNOWN_ITEM: {
    hi: w => `Naya saman "${w.rawName || ''}" — list mein rakha gaya hai.`,
    en: w => `Unlisted item "${w.rawName || ''}" kept by name.`
  },
  FUZZY_ITEM: {
    hi: () => 'Naam milta-julta match hua hai — confirm karein.',
    en: () => 'Item matched approximately — please verify.'
  },
  NUMBER_WITHOUT_ITEM: {
    hi: w => `Number "${w.value}" bina saman ke aaya.`,
    en: w => `Number "${w.value}" had no matching item.`
  }
};

/**
 * Format a parser warning object into a readable message.
 * @param {object} w
 * @param {string} [lang='hi']
 * @returns {string}
 */
export function formatWarning(w, lang = 'hi') {
  const entry = WARNING_LABELS[w?.code];
  if (!entry) return w?.code || 'Check input';
  return (lang === 'en' ? entry.en : entry.hi)(w);
}
