import { bootPage, updateSignboardShopName } from './shared.js';
import { FALLBACK_LANGUAGE_STATUS } from './ui/language-picker.js';
import { savePriceOverride, clearPriceOverrides, clearCustomItems, seedDemoPrices, itemDisplayName, loadShopName, saveShopName } from './domain/catalog.js';
import { formatStockEntry } from './domain/sales-summary.js';
import { toPaise, fromPaise } from './domain/money.js';
import { formatINR } from './domain/billing.js';
import { escapeHtml } from './domain/invoice-render.js';
import { mount as mountConfirm } from './ui/confirm-sheet.js';

const ctx = await bootPage('settings');
const { store, items, toast } = ctx;

let pendingReset = false;
let searchQuery = '';

function renderSettings() {
  const el = document.getElementById('settings-mount');
  if (!el) return;
  const state = store.get();
  const lang = state.lang || 'hi';
  const langRows = ctx.languageStatus?.length ? ctx.languageStatus : FALLBACK_LANGUAGE_STATUS;
  const stockEntries = Object.entries(state.stock || {});
  const filtered = items.filter(it => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return it.id.includes(q) || Object.values(it.names || {}).flat().some(n => n.toLowerCase().includes(q));
  }).slice(0, 20);

  el.innerHTML = `
    <section class="section-block card-box">
      <h2>Shop Signboard / दुकान का नाम</h2>
      <p class="muted">Yeh naam header signboard aur print kiye gaye bills/claims par dikhega.</p>
      <form id="shop-name-form" class="typed-form">
        <label class="sr-only" for="shop-name-input">Shop Name</label>
        <input id="shop-name-input" class="typed-input" type="text" value="${escapeHtml(loadShopName(globalThis.localStorage))}" placeholder="My Kirana Store" />
        <button type="submit" class="btn btn-primary">Save Shop Name</button>
      </form>
    </section>

    <section class="section-block card-box">
      <h2>Demo &amp; Data Controls / डेमो और डेटा</h2>
      <p class="muted">Demo video ya testing ke liye Sharma Traders ka sample order aur 5 prices load karein.</p>
      <div class="sheet-actions">
        <button type="button" class="btn btn-primary" id="btn-seed-demo">Load Demo Shop (Sharma Traders)</button>
        <button type="button" class="btn btn-danger" id="btn-reset-data">Reset All Data</button>
      </div>
    </section>

    <section class="section-block card-box">
      <h2>Stock / माल स्टॉक</h2>
      <p class="muted">Delivery receive hone par stock badhta hai aur Bol-Bill finalize hone par ghatta hai (void karne par wapas judta hai).</p>
      ${stockEntries.length === 0 ? `
        <div class="empty-card">Abhi stock mein koi item nahi hai. Delivery page par maal receive karein.</div>
      ` : `
        <div class="table-scroll">
          <table class="data-table">
            <thead><tr><th>Item</th><th class="num">Available</th><th>Status</th></tr></thead>
            <tbody>
              ${stockEntries.map(([id, entry]) => {
                const it = items.find(x => x.id === id);
                const label = itemDisplayName(it, lang) || id;
                const lowThreshold = entry.unit === 'g' || entry.unit === 'ml' ? 2000 : 3;
                const low = entry.qty <= lowThreshold;
                return `
                  <tr class="${low ? 'row-warn' : ''}">
                    <td><strong>${escapeHtml(label)}</strong> <small class="muted">(${escapeHtml(id)})</small></td>
                    <td class="num">${escapeHtml(formatStockEntry(entry))}</td>
                    <td>${low ? '<span class="badge badge-warn">⚠ Low Stock</span>' : '<span class="badge badge-ok">✓ In Stock</span>'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    </section>

    <section class="section-block card-box">
      <div class="section-head-row">
        <div>
          <h2>Language Status / भाषा स्थिति</h2>
          <p class="muted">Hindi and English tested; Kannada, Telugu, Tamil, Marathi, Bengali and Gujarati in beta.</p>
        </div>
        <a class="btn btn-secondary" href="/pages/language-check.html">Test All 8 Languages →</a>
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Code</th><th>Language</th><th>Locale</th><th>Status</th><th>Voice Tested</th></tr></thead>
          <tbody>
            ${langRows.map(m => `
              <tr>
                <td><code>${escapeHtml(m.code)}</code></td>
                <td>${escapeHtml(m.nativeLabel)} (${escapeHtml(m.label)})</td>
                <td><code>${escapeHtml(m.locale)}</code></td>
                <td>
                  <span class="status-chip ${m.status === 'verified' ? 'status-complete' : 'status-partial'}">
                    ${m.status === 'verified' ? '✓ verified' : `⚠ ${escapeHtml(m.status)}`}
                  </span>
                </td>
                <td>${m.voiceTested ? 'Yes' : 'No'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="section-block card-box">
      <h2>Catalog Prices / सामान के भाव</h2>
      <p class="muted">Items marked <span class="badge badge-demo">demo price</span> use starter demo values — edit any price below to save a <span class="badge badge-ok">custom price</span>.</p>
      <div class="field-row">
        <input type="search" id="catalog-search" class="typed-input" value="${escapeHtml(searchQuery)}" placeholder="Search item (e.g. paneer, tel, rice)..." />
      </div>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>Item</th><th>Unit</th><th class="num">Price (₹)</th><th>Source</th></tr></thead>
          <tbody>
            ${filtered.map(it => `
              <tr>
                <td><strong>${escapeHtml(itemDisplayName(it, lang))}</strong> <small class="muted">(${escapeHtml(it.id)})</small></td>
                <td>${escapeHtml(it.defaultUnit)}</td>
                <td class="num">
                  <input type="number" min="1" step="1" class="cell-input cat-price-inp" data-id="${escapeHtml(it.id)}"
                    value="${escapeHtml(fromPaise(it.defaultPricePaise))}" aria-label="Price for ${escapeHtml(it.id)}" />
                </td>
                <td>
                  ${it.demoPrice
                    ? '<span class="badge badge-demo">★ demo price</span>'
                    : `<span class="badge badge-ok">✓ custom price (${escapeHtml(formatINR(it.defaultPricePaise))})</span>`}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  el.querySelector('#shop-name-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const inp = el.querySelector('#shop-name-input');
    const saved = saveShopName(globalThis.localStorage, inp?.value);
    updateSignboardShopName();
    toast(`Shop name saved: ${saved}`, 'success');
  });

  el.querySelector('#btn-seed-demo')?.addEventListener('click', () => {
    seedDemoPrices(globalThis.localStorage);
    ctx.refreshItems();
    store.dispatch({
      type: 'ORDER_ADD',
      payload: {
        supplier: 'Sharma Traders',
        lines: [
          { itemId: 'cooking_oil', rawName: 'tel', qty: 20, unit: 'packet' },
          { itemId: 'rice', rawName: 'chawal', qty: 10, unit: 'bag' },
          { itemId: 'soap', rawName: 'sabun', qty: 15, unit: 'box' }
        ]
      }
    });
    toast('Demo shop loaded: Sharma Traders PO + 5 prices!', 'success');
  });

  el.querySelector('#btn-reset-data')?.addEventListener('click', () => {
    pendingReset = true;
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  });

  el.querySelector('#catalog-search')?.addEventListener('input', e => {
    searchQuery = e.target.value;
    renderSettings();
    const inp = document.getElementById('catalog-search');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(searchQuery.length, searchQuery.length);
    }
  });

  el.querySelectorAll('.cat-price-inp').forEach(inp => {
    inp.addEventListener('change', e => {
      const paise = toPaise(e.target.value);
      if (paise && paise > 0) {
        savePriceOverride(globalThis.localStorage, e.target.dataset.id, paise);
        ctx.refreshItems();
        store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
        toast('Custom rate saved', 'success');
      }
    });
  });
}

mountConfirm(document.getElementById('confirm-mount'), store, {
  ...ctx,
  getSheet() {
    if (!pendingReset) return null;
    return {
      title: 'Saara Data Reset Karein? / Reset All Data',
      bodyHtml: '<p>Sabhi orders, deliveries, claims, bills, stock aur custom prices clear ho jayenge.</p>',
      confirmLabel: 'Haan, Reset Karein',
      readBackText: 'Kya saara shop data reset karein?',
      onConfirm() {
        clearPriceOverrides(globalThis.localStorage);
        clearCustomItems(globalThis.localStorage);
        ctx.refreshItems();
        store.dispatch({ type: 'RESET' });
        pendingReset = false;
        toast('All local data reset', 'info');
      },
      onCancel() {
        pendingReset = false;
        store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
      }
    };
  }
});

renderSettings();
store.subscribe(renderSettings);
