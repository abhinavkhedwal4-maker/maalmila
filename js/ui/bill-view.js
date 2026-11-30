import { buildBill, formatINR } from '../domain/billing.js';
import { itemDisplayName } from '../domain/catalog.js';
import { toPaise, fromPaise } from '../domain/money.js';
import { convert } from '../nlp/units.js';
import { checkLineStock } from '../domain/sales-summary.js';
import { escapeHtml, renderBillHtml, whatsappBillUrl, openPrintWindow } from '../domain/invoice-render.js';

/**
 * Evaluate per-line accuracy guard flags for Bol-Bill so nothing is guessed silently.
 * Returns { status, reasons, canFinalize, lineTotalPaise }.
 * @param {object} line
 * @param {number | null} lineTotalPaise
 * @param {object | undefined} item
 * @returns {{ status: string, badgeClass: string, blockers: string[] }}
 */
export function evaluateLineGuard(line, lineTotalPaise, item) {
  const blockers = [];
  if (line._ambiguousK) blockers.push('ambiguous');
  if (line._needsQty) blockers.push('needs qty');
  if (line._fuzzyConfirm) blockers.push('fuzzy match');
  if (line._unknownItem && !line._unknownAccepted && lineTotalPaise == null) blockers.push('unknown');

  const unitMismatch = Boolean(
    line.unit
    && item?.defaultUnit
    && line.unitPricePaise == null
    && line.lineTotalPaise == null
    && convert(line.qty, line.unit, item.defaultUnit) == null
  );
  if (unitMismatch) blockers.push('unit mismatch');
  else if (lineTotalPaise == null) blockers.push('needs price');

  // Implausible check: qty > 100 (kg/l/units) or line total > Rs 50,000 (5,000,000 paise)
  const qtyInBase = item?.defaultUnit ? convert(line.qty, line.unit || item.defaultUnit, item.defaultUnit) : line.qty;
  const qtyHigh = (qtyInBase != null ? qtyInBase : line.qty) > 100;
  const priceHigh = (lineTotalPaise || 0) > 5000000 || (line.unitPricePaise || 0) > 5000000;
  if ((qtyHigh || priceHigh) && !line._implausibleConfirmed) {
    blockers.push('check value');
  }

  if (!blockers.length) {
    return { status: 'confirmed', badgeClass: 'badge-ok', blockers: [], unitMismatch: false };
  }
  return {
    status: blockers[0],
    badgeClass: 'badge-warn',
    blockers,
    unitMismatch
  };
}

/**
 * Mount the Bol-Bill live bill builder with line-by-line receipt cards, accuracy guards,
 * stock warnings, rate memory prompt, GST, WhatsApp share, and printable invoice.
 * @param {HTMLElement} rootEl
 * @param {object} store
 * @param {object} ctx
 * @returns {() => void}
 */
export function mount(rootEl, store, ctx = {}) {
  if (!rootEl) return () => {};
  let gstPercent = 0;

  function render() {
    const state = store.get();
    const draft = state.draftSale || [];
    const items = ctx.items || [];
    const lang = state.lang || 'hi';
    const stock = state.stock || {};
    const customerName = ctx.getCustomer?.() || '';
    const ratePrompt = ctx.getRatePrompt?.() || null;
    const bill = buildBill(draft, items, { gstPercent });

    const evaluated = bill.lines.map((l, idx) => {
      const it = items.find(x => x.id === l.itemId);
      const guard = evaluateLineGuard(l, l.totalPaise, it);
      const stockInfo = checkLineStock(l, stock, it);
      return { line: l, idx, item: it, guard, stockInfo };
    });

    const allConfirmed = draft.length > 0
      && bill.complete
      && evaluated.every(e => e.guard.blockers.length === 0);

    rootEl.innerHTML = `
      <div class="bill-card bol-bill-card">
        <div class="card-head">
          <div>
            <h3>Bol-Bill Live Receipt / बोल-बिल</h3>
            <span class="muted">Har line confirm hone ke baad hi pakka bill banega</span>
          </div>
          <div class="head-actions">
            <button type="button" class="btn btn-secondary btn-undo" ${draft.length ? '' : 'disabled'}>Undo / हटाओ</button>
            <button type="button" class="btn btn-secondary btn-clear" ${draft.length ? '' : 'disabled'}>Cancel Bill</button>
          </div>
        </div>

        <div id="bill-live-announce" class="sr-only" aria-live="polite">
          ${escapeHtml(ctx.getAnnouncement?.() || '')}
        </div>

        ${ratePrompt ? `
          <div class="clarify-banner" role="region" aria-label="Save rate prompt">
            <span><strong>Is rate ko save karun?</strong> (${escapeHtml(ratePrompt.name)}: ${escapeHtml(formatINR(ratePrompt.pricePaise))}/${escapeHtml(ratePrompt.unit)})</span>
            <button type="button" class="btn btn-confirm btn-save-rate">Haan, Save Rate</button>
            <button type="button" class="btn btn-secondary btn-skip-rate">Sirf is bill ke liye</button>
          </div>
        ` : ''}

        ${draft.length === 0 ? `
          <div class="empty-card">
            Boliye ya type karein — jaise: <code>"8K paneer do kilo paneer"</code>, <code>"2 kilo paneer do"</code>, ya <code>"aaj ki bikri kitni hui"</code>
          </div>
        ` : `
          <div class="receipt-lines">
            ${evaluated.map(({ line: l, idx, item: it, guard, stockInfo }) => {
              const nativeName = it ? itemDisplayName(it, lang === 'auto' ? 'hi' : lang) : '';
              const label = nativeName && l.itemId ? `${nativeName} (${l.itemId})` : (l.rawName || l.itemId || 'Item');
              const rateSource = l.lineTotalPaise != null || l.unitPricePaise != null
                ? 'spoken'
                : (it?.customPrice ? 'custom price' : (it?.demoPrice ? 'demo price' : ''));
              const unitPriceRupees = l.unitPricePaise != null
                ? fromPaise(l.unitPricePaise)
                : (it?.defaultPricePaise != null ? fromPaise(it.defaultPricePaise) : '');

              const chipIcon = guard.blockers.length ? '⚠' : '✓';
              const rateIcon = rateSource === 'demo price' ? '★' : (rateSource === 'spoken' ? '🎙' : '✓');
              return `
                <article class="receipt-line ${guard.blockers.length ? 'is-flagged' : 'is-ok'}" data-line="${idx}">
                  <div class="receipt-line-top">
                    <div class="receipt-title">
                      <span class="line-index">#${idx + 1}</span>
                      <strong>${escapeHtml(label)}</strong>
                      <span class="badge ${guard.badgeClass}">${chipIcon} ${escapeHtml(guard.status)}</span>
                      ${rateSource ? `<span class="badge ${rateSource === 'demo price' ? 'badge-demo' : 'badge-ok'}">${rateIcon} ${escapeHtml(rateSource)}</span>` : ''}
                      ${stockInfo.hasStock ? `
                        <span class="badge ${stockInfo.exceeds || stockInfo.lowStock ? 'badge-warn' : ''}">
                          ${stockInfo.exceeds || stockInfo.lowStock ? '⚠' : '📦'} Stock: ${escapeHtml(stockInfo.availableText)}${stockInfo.exceeds ? ' (Kam hai!)' : (stockInfo.lowStock ? ' (Low)' : '')}
                        </span>
                      ` : ''}
                    </div>
                    <div class="receipt-amount">${escapeHtml(formatINR(l.totalPaise))}</div>
                  </div>

                  <div class="receipt-line-controls">
                    <label>Qty:
                      <input type="number" min="0.1" step="0.25" class="cell-input qty-input" data-idx="${idx}"
                        value="${l._needsQty ? '' : escapeHtml(l.qty)}" placeholder="kitna?" aria-label="Quantity for ${escapeHtml(label)}" />
                    </label>
                    <label>Unit:
                      <input type="text" class="cell-input unit-input" data-idx="${idx}"
                        value="${escapeHtml(l.unit || it?.defaultUnit || '')}" placeholder="unit" aria-label="Unit for ${escapeHtml(label)}" />
                    </label>
                    <label>Rate (₹):
                      <input type="number" min="0" step="1" class="cell-input price-input" data-idx="${idx}"
                        value="${escapeHtml(unitPriceRupees)}" placeholder="₹?" aria-label="Rate for ${escapeHtml(label)}" />
                    </label>
                    <button type="button" class="btn-mini remove-line-btn" data-idx="${idx}" aria-label="Remove line ${idx + 1}">Hatao</button>
                  </div>

                  ${l._ambiguousK ? `
                    <div class="clarify-banner" role="alert">
                      <span><strong>"${escapeHtml(l._ambiguousK.asQty)}k" matlab?</strong> 8 kilo ya ₹${escapeHtml(l._ambiguousK.asRupees)}?</span>
                      <button type="button" class="btn btn-secondary k-qty-btn" data-idx="${idx}" data-val="${l._ambiguousK.asQty}">${escapeHtml(l._ambiguousK.asQty)} kilo</button>
                      <button type="button" class="btn btn-secondary k-rs-btn" data-idx="${idx}" data-val="${l._ambiguousK.asRupees}">₹${escapeHtml(l._ambiguousK.asRupees)}</button>
                    </div>
                  ` : ''}

                  ${l._needsQty ? `
                    <div class="clarify-banner" role="alert">
                      <span><strong>Kitna?</strong> Matra batayein (${escapeHtml(l.rawName || l.itemId)}).</span>
                      <button type="button" class="btn btn-secondary ask-qty-btn" data-idx="${idx}">Speak Qty</button>
                      <button type="button" class="btn btn-secondary confirm-one-btn" data-idx="${idx}">1 ${escapeHtml(l.unit || it?.defaultUnit || 'unit')} rakhein</button>
                    </div>
                  ` : ''}

                  ${l._fuzzyConfirm ? `
                    <div class="clarify-banner" role="alert">
                      <span><strong>${escapeHtml(nativeName || l.itemId)}, sahi?</strong> (Aapne "${escapeHtml(l.rawName)}" kaha)</span>
                      <button type="button" class="btn btn-confirm fuzzy-yes-btn" data-idx="${idx}">Haan, Sahi Hai</button>
                      <button type="button" class="btn btn-danger remove-line-btn" data-idx="${idx}">Nahi, Hatao</button>
                    </div>
                  ` : ''}

                  ${guard.unitMismatch ? `
                    <div class="clarify-banner" role="alert">
                      <span><strong>Unit mismatch:</strong> ${escapeHtml(l.rawName || l.itemId)} <code>${escapeHtml(it.defaultUnit)}</code> mein bikta hai, aapne <code>${escapeHtml(l.unit)}</code> kaha.</span>
                      <button type="button" class="btn btn-secondary use-cat-unit-btn" data-idx="${idx}" data-unit="${escapeHtml(it.defaultUnit)}">${escapeHtml(l.qty)} ${escapeHtml(it.defaultUnit)} karein</button>
                    </div>
                  ` : ''}

                  ${l._unknownItem ? `
                    <div class="clarify-banner" role="alert">
                      <span>Naya saman <strong>"${escapeHtml(l.rawName)}"</strong> catalog mein nahi hai.</span>
                      <button type="button" class="btn btn-secondary save-custom-item-btn" data-idx="${idx}">Save Custom Item</button>
                    </div>
                  ` : ''}

                  ${guard.blockers.includes('check value') ? `
                    <div class="clarify-banner" role="alert">
                      <span><strong>Badi value check:</strong> ${escapeHtml(l.qty)} ${escapeHtml(l.unit || '')} / ${escapeHtml(formatINR(l.totalPaise))} — kya yeh sahi hai?</span>
                      <button type="button" class="btn btn-confirm implausible-yes-btn" data-idx="${idx}">Haan, Sahi Hai</button>
                    </div>
                  ` : ''}
                </article>
              `;
            }).join('')}
          </div>

          <div class="bill-controls">
            <label>Customer / ग्राहक:
              <div class="inline-group">
                <input type="text" class="inline-input cust-input" value="${escapeHtml(customerName)}" placeholder="Walk-in" />
                <button type="button" class="btn btn-secondary ask-cust-btn">Speak Name</button>
              </div>
            </label>
            <label>GST %:
              <select class="inline-select gst-select">
                ${[0, 5, 12, 18].map(g => `<option value="${g}" ${gstPercent === g ? 'selected' : ''}>${g}%</option>`).join('')}
              </select>
            </label>
          </div>

          <div class="bill-totals">
            <div>Subtotal: <strong>${escapeHtml(formatINR(bill.subtotalPaise))}</strong></div>
            ${bill.gstPaise ? `<div>GST (${gstPercent}%): <strong>${escapeHtml(formatINR(bill.gstPaise))}</strong></div>` : ''}
            <div class="grand-total">Running Total: <strong>${escapeHtml(formatINR(bill.totalPaise))}</strong></div>
          </div>

          <div class="sticky-total-bar" aria-label="Sticky bill total">
            <div>
              <div class="brand-sub">Total (${escapeHtml(draft.length)} lines)</div>
              <div class="sticky-total-amount">${escapeHtml(formatINR(bill.totalPaise))}</div>
            </div>
            <button type="button" class="btn btn-primary btn-finalize" ${allConfirmed ? '' : 'disabled'}>
              Bill banao ✓
            </button>
          </div>

          <div class="sheet-actions">
            <button type="button" class="btn btn-secondary btn-readback">🔊 Read Back Total</button>
            <button type="button" class="btn btn-secondary btn-print" ${allConfirmed ? '' : 'disabled'}>🖨 Print Preview</button>
            <a class="btn btn-confirm btn-wa-draft ${allConfirmed ? '' : 'is-disabled'}"
              href="${allConfirmed ? escapeHtml(whatsappBillUrl(bill, { customer: customerName || 'Walk-in', gstPercent, items })) : '#'}"
              target="_blank" rel="noopener noreferrer">💬 WhatsApp Bill</a>
          </div>
        `}
      </div>
    `;

    rootEl.querySelector('.btn-undo')?.addEventListener('click', () => ctx.onUndo?.());
    rootEl.querySelector('.btn-clear')?.addEventListener('click', () => ctx.onRequestClear?.());

    rootEl.querySelector('.btn-save-rate')?.addEventListener('click', () => ctx.onSaveRate?.());
    rootEl.querySelector('.btn-skip-rate')?.addEventListener('click', () => ctx.onSkipRate?.());

    rootEl.querySelectorAll('.remove-line-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onRemoveLine?.(Number(btn.dataset.idx)));
    });
    rootEl.querySelectorAll('.k-qty-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onResolveK?.(Number(btn.dataset.idx), 'qty', Number(btn.dataset.val)));
    });
    rootEl.querySelectorAll('.k-rs-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onResolveK?.(Number(btn.dataset.idx), 'rupees', Number(btn.dataset.val)));
    });
    rootEl.querySelectorAll('.ask-qty-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onAskQty?.(Number(btn.dataset.idx)));
    });
    rootEl.querySelectorAll('.confirm-one-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onSetLineQty?.(Number(btn.dataset.idx), 1));
    });
    rootEl.querySelectorAll('.fuzzy-yes-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onConfirmFuzzy?.(Number(btn.dataset.idx)));
    });
    rootEl.querySelectorAll('.use-cat-unit-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onSetLineUnit?.(Number(btn.dataset.idx), btn.dataset.unit));
    });
    rootEl.querySelectorAll('.save-custom-item-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onRequestSaveCustom?.(Number(btn.dataset.idx)));
    });
    rootEl.querySelectorAll('.implausible-yes-btn').forEach(btn => {
      btn.addEventListener('click', () => ctx.onConfirmImplausible?.(Number(btn.dataset.idx)));
    });

    rootEl.querySelectorAll('.qty-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const idx = Number(e.target.dataset.idx);
        const val = Number(e.target.value);
        if (Number.isFinite(val) && val > 0) ctx.onSetLineQty?.(idx, val);
      });
    });
    rootEl.querySelectorAll('.unit-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const idx = Number(e.target.dataset.idx);
        ctx.onSetLineUnit?.(idx, e.target.value.trim() || null);
      });
    });
    rootEl.querySelectorAll('.price-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const idx = Number(e.target.dataset.idx);
        const p = toPaise(e.target.value);
        if (p != null && p > 0) ctx.onSetLinePrice?.(idx, p);
      });
    });

    rootEl.querySelector('.cust-input')?.addEventListener('input', e => {
      ctx.onSetCustomer?.(e.target.value);
    });
    rootEl.querySelector('.ask-cust-btn')?.addEventListener('click', () => ctx.onAskCustomer?.());

    rootEl.querySelector('.gst-select')?.addEventListener('change', e => {
      gstPercent = Number(e.target.value || 0);
      render();
    });

    rootEl.querySelector('.btn-readback')?.addEventListener('click', () => {
      ctx.onReadBackBill?.(bill, gstPercent);
    });

    rootEl.querySelector('.btn-finalize')?.addEventListener('click', () => {
      if (!allConfirmed) return;
      ctx.onFinalize?.({ gstPercent, customer: customerName.trim(), items, bill });
    });

    rootEl.querySelector('.btn-print')?.addEventListener('click', () => {
      openPrintWindow(renderBillHtml(bill, { customer: customerName.trim() || 'Walk-in', gstPercent, items }));
    });
  }

  render();
  return store.subscribe(render);
}
