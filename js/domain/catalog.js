const PRICE_KEY = 'maalmila:prices:v1';
const CUSTOM_ITEMS_KEY = 'maalmila:custom-items:v1';
const SHOP_NAME_KEY = 'maalmila:shop-name:v1';

/**
 * Load the shopkeeper's configured signboard/invoice shop name.
 * @param {Storage} [storage]
 * @returns {string}
 */
export function loadShopName(storage = globalThis.localStorage) {
  try {
    const val = storage?.getItem(SHOP_NAME_KEY);
    return val && val.trim() ? val.trim() : 'My Kirana Store';
  } catch {
    return 'My Kirana Store';
  }
}

/**
 * Persist the shopkeeper's signboard/invoice shop name.
 * @param {Storage} storage
 * @param {string} name
 * @returns {string}
 */
export function saveShopName(storage, name) {
  const clean = String(name || '').trim() || 'My Kirana Store';
  try { storage?.setItem(SHOP_NAME_KEY, clean); } catch {}
  return clean;
}

/**
 * Return custom/demo price overrides map { [itemId]: numberPaise } from storage.
 * @param {Storage} [storage]
 * @returns {Record<string, number>}
 */
export function loadPriceOverrides(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(PRICE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Save a single item's price override in integer paise.
 * @param {Storage} storage
 * @param {string} itemId
 * @param {number} pricePaise
 * @returns {Record<string, number>}
 */
export function savePriceOverride(storage, itemId, pricePaise) {
  const map = loadPriceOverrides(storage);
  if (Number.isInteger(pricePaise) && pricePaise > 0) {
    map[itemId] = pricePaise;
  } else {
    delete map[itemId];
  }
  try { storage?.setItem(PRICE_KEY, JSON.stringify(map)); } catch {}
  return map;
}

/**
 * Clear all custom price overrides from storage.
 * @param {Storage} [storage]
 */
export function clearPriceOverrides(storage = globalThis.localStorage) {
  try { storage?.removeItem(PRICE_KEY); } catch {}
}

/**
 * Load user-saved custom kirana items from storage.
 * @param {Storage} [storage]
 * @returns {Array<object>}
 */
export function loadCustomItems(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(CUSTOM_ITEMS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Save a new custom item (confirmed by user) to storage.
 * @param {Storage} storage
 * @param {{ name: string, defaultUnit?: string, defaultPricePaise?: number | null }} spec
 * @returns {object}
 */
export function saveCustomItem(storage, { name, defaultUnit = 'pcs', defaultPricePaise = null }) {
  const list = loadCustomItems(storage);
  const clean = String(name || '').trim();
  const slug = 'custom_' + clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const id = slug || `custom_${Date.now()}`;
  const entry = {
    id,
    names: { hi: [clean], en: [clean], kn: [], te: [], ta: [], mr: [], bn: [], gu: [] },
    defaultUnit: defaultUnit || 'pcs',
    defaultPricePaise: Number.isInteger(defaultPricePaise) && defaultPricePaise > 0 ? defaultPricePaise : null,
    demoPrice: false,
    customItem: true
  };
  const next = [...list.filter(x => x.id !== id), entry];
  try { storage?.setItem(CUSTOM_ITEMS_KEY, JSON.stringify(next)); } catch {}
  return entry;
}

/**
 * Clear all custom items from storage.
 * @param {Storage} [storage]
 */
export function clearCustomItems(storage = globalThis.localStorage) {
  try { storage?.removeItem(CUSTOM_ITEMS_KEY); } catch {}
}

/**
 * Merge stored price overrides and custom items into the catalog items array.
 * @param {Array<object>} items
 * @param {Record<string, number>} [overrides={}]
 * @param {Array<object>} [customItems=[]]
 * @returns {Array<object>}
 */
export function mergeCatalogPrices(items, overrides = {}, customItems = []) {
  const base = [...items, ...customItems];
  return base.map(it => (
    Object.hasOwn(overrides, it.id)
      ? { ...it, defaultPricePaise: overrides[it.id], demoPrice: false, customPrice: true }
      : { ...it }
  ));
}

/**
 * Seed 5 common kirana demo price overrides for the Settings "Load demo shop" flow.
 * @param {Storage} [storage]
 * @returns {Record<string, number>}
 */
export function seedDemoPrices(storage = globalThis.localStorage) {
  const demo = {
    cooking_oil: 14500,
    rice: 7500,
    soap: 3500,
    paneer: 40000,
    milk: 6400
  };
  try { storage?.setItem(PRICE_KEY, JSON.stringify(demo)); } catch {}
  return demo;
}

/**
 * Return a readable display name for a catalog item in the preferred language.
 * @param {object} item
 * @param {string} [lang='hi']
 * @returns {string}
 */
export function itemDisplayName(item, lang = 'hi') {
  if (!item) return '';
  const list = item.names?.[lang];
  if (Array.isArray(list) && list.length) return list[0];
  return item.names?.hi?.[0] || item.names?.en?.[0] || item.id;
}
