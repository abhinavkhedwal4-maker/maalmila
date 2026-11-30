import { bootPage } from './shared.js';
import { parseSale } from './nlp/parse-sale.js';
import { parseBillCommand } from './nlp/parse-bill-command.js';
import { parseNumber } from './nlp/numbers.js';
import { tokenize } from './nlp/normalize.js';
import { formatINR, buildBill } from './domain/billing.js';
import { savePriceOverride, saveCustomItem, itemDisplayName } from './domain/catalog.js';
import { todaySalesSummary, formatStockEntry } from './domain/sales-summary.js';
import { renderBillHtml, whatsappBillUrl, openPrintWindow, escapeHtml } from './domain/invoice-render.js';
import { mount as mountMic } from './ui/mic-button.js';
import { mount as mountBill, evaluateLineGuard } from './ui/bill-view.js';
import { mount as mountConfirm } from './ui/confirm-sheet.js';

const ctx = await bootPage('bill');
const { store, index, items, recognizer, speaker, toast } = ctx;

let customerName = '';
let announcement = '';
let ratePrompt = null;
let confirmAction = null;
let queryBanner = '';

function speakInLang(hiText, nativeText) {
  const lang = store.get().lang || 'hi';
  announcement = nativeText || hiText;
  speaker.speak(nativeText || hiText, lang, hiText);
}

function hydrateLineWarnings(lines, warnings) {
  return lines.map((l, idx) => {
    const lineWarnings = warnings.filter(w => w.line === idx);
    const out = { ...l };
    const ambig = lineWarnings.find(w => w.code === 'AMBIGUOUS_K');
    if (ambig) out._ambiguousK = { asQty: ambig.asQty, asRupees: ambig.asRupees };
    if (lineWarnings.some(w => w.code === 'NO_QTY')) out._needsQty = true;
    if (lineWarnings.some(w => w.code === 'FUZZY_ITEM')) out._fuzzyConfirm = true;
    if (lineWarnings.some(w => w.code === 'UNKNOWN_ITEM')) out._unknownItem = true;
    return out;
  });
}

function lineReadBackPhrase(line, totalPaise) {
  const it = items.find(x => x.id === line.itemId);
  const name = itemDisplayName(it, store.get().lang) || line.rawName || line.itemId || 'item';
  if (line._ambiguousK) return `${line._ambiguousK.asQty} kilo ya ${line._ambiguousK.asRupees} rupaye?`;
  if (line._needsQty) return `${name} kitna?`;
  if (line._fuzzyConfirm) return `${name}, sahi?`;
  if (totalPaise == null) return `${line.qty} ${line.unit || ''} ${name}, rate batayein`;
  return `${line.qty} ${line.unit || ''} ${name}, ${formatINR(totalPaise)}`;
}

function showTodaySummary() {
  const sum = todaySalesSummary(store.get().sales || [], items);
  const topText = sum.topItem ? `Top item: ${sum.topItem.name} (${formatINR(sum.topItem.totalPaise)})` : 'Top item: —';
  const msg = `Aaj ki bikri: ${formatINR(sum.totalPaise)} (${sum.billCount} bills). ${topText}`;
  queryBanner = msg;
  speakInLang(msg, msg);
  renderQueryBanner();
  renderSalesHistory();
}

function renderQueryBanner() {
  const el = document.getElementById('query-banner-mount');
  if (!el) return;
  if (!queryBanner) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = `
    <div class="info-banner" role="status" aria-live="polite">
      <span>${escapeHtml(queryBanner)}</span>
      <button type="button" class="btn-mini" id="dismiss-query-btn">OK</button>
    </div>
  `;
  el.querySelector('#dismiss-query-btn')?.addEventListener('click', () => {
    queryBanner = '';
    renderQueryBanner();
  });
}

function renderSalesHistory() {
  const el = document.getElementById('sales-history');
  if (!el) return;
  const sales = store.get().sales || [];
  const sum = todaySalesSummary(sales, items);

  el.innerHTML = `
    <div class="section-head-row">
      <div>
        <h2>Recent Bills / हाल के बिल</h2>
        <p class="muted">
          Aaj ki bikri: <strong>${escapeHtml(formatINR(sum.totalPaise))}</strong>
          (${escapeHtml(sum.billCount)} active bills${sum.topItem ? ` · Top: ${escapeHtml(sum.topItem.name)}` : ''})
        </p>
      </div>
      <button type="button" class="btn btn-secondary" id="btn-today-sales">Aaj ki Bikri Suno</button>
    </div>
    ${!sales.length ? `<div class="empty-card">Abhi koi finalized bill nahi hai.</div>` : sales.map(s => `
      <article class="list-card ${s.voided ? 'is-voided' : ''}">
        <div class="card-head">
          <div>
            <strong>${escapeHtml(s.id)}</strong> — ${escapeHtml(s.customer || 'Walk-in')}
            ${s.voided ? '<span class="badge badge-warn">VOIDED</span>' : '<span class="badge badge-ok">SAVED</span>'}
            ${s.gstPercent ? `<span class="badge">GST ${escapeHtml(s.gstPercent)}%</span>` : ''}
          </div>
          <strong>${escapeHtml(formatINR(s.totalPaise))}</strong>
        </div>
        <ul class="compact-list">
          ${(s.lines || []).map(l => `<li>${escapeHtml(l.qty)} ${escapeHtml(l.unit || '')} ${escapeHtml(l.rawName || l.itemId)} — ${escapeHtml(formatINR(l.totalPaise))}</li>`).join('')}
        </ul>
        <div class="sheet-actions">
          <button type="button" class="btn btn-secondary print-saved-bill" data-id="${escapeHtml(s.id)}">Re-print</button>
          <a class="btn btn-secondary" href="${escapeHtml(whatsappBillUrl(s, { id: s.id, customer: s.customer, gstPercent: s.gstPercent, items }))}" target="_blank" rel="noopener noreferrer">Re-share WhatsApp</a>
          ${s.voided ? '' : `<button type="button" class="btn btn-danger void-saved-bill" data-id="${escapeHtml(s.id)}">Void Bill</button>`}
        </div>
      </article>
    `).join('')}
  `;

  el.querySelector('#btn-today-sales')?.addEventListener('click', showTodaySummary);

  el.querySelectorAll('.print-saved-bill').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = sales.find(x => x.id === btn.dataset.id);
      if (s) openPrintWindow(renderBillHtml(s, { id: s.id, customer: s.customer, gstPercent: s.gstPercent, items, voided: s.voided }));
    });
  });

  el.querySelectorAll('.void-saved-bill').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = sales.find(x => x.id === btn.dataset.id);
      if (!s) return;
      confirmAction = { type: 'VOID_SALE', sale: s };
      speakInLang(`Bill ${s.id} void karein?`, `Void bill ${s.id}?`);
      store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
    });
  });
}

function maybeTriggerRateMemory(lineIdx, pricePaise) {
  const cur = store.get().draftSale || [];
  const line = cur[lineIdx];
  if (!line?.itemId) return;
  const it = items.find(x => x.id === line.itemId);
  if (!it) return;
  if (it.defaultPricePaise == null || it.demoPrice || it.defaultPricePaise !== pricePaise) {
    const unit = line.unit || it.defaultUnit || 'kg';
    ratePrompt = {
      itemId: it.id,
      name: itemDisplayName(it, store.get().lang) || it.id,
      pricePaise,
      unit
    };
    speakInLang('Is rate ko save karun?');
  }
}

mountMic(document.getElementById('mic-mount'), store, {
  recognizer,
  speaker,
  micLabel: 'Bol-Bill Mic',
  placeholder: 'e.g. "8K paneer do kilo paneer", "paneer 3 kilo kar do", "doosra wala hatao", "aaj ki bikri kitni hui"',
  examples: [
    '8K paneer do kilo paneer',
    'paneer 3 kilo kar do',
    'doosra wala hatao',
    'bill banao',
    'aaj ki bikri kitni hui',
    'paneer kitna bacha hai'
  ],
  async onTranscript(text) {
    const lex = await ctx.resolveLex(text);
    const cur = store.get().draftSale || [];

    const cmd = parseBillCommand(text, { lex, index, draftLines: cur });
    if (cmd) {
      switch (cmd.type) {
        case 'CANCEL_ALL':
          if (!cur.length) { toast('Bill khali hai', 'info'); return; }
          confirmAction = { type: 'CLEAR_DRAFT' };
          speakInLang('Pura bill cancel karein?');
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
          return;

        case 'UNDO':
          if (!cur.length) { toast('Hataane ke liye koi line nahi hai', 'info'); return; }
          store.dispatch({ type: 'SALE_LINE_REMOVE', payload: { index: cur.length - 1 } });
          speakInLang('Aakhri line hata di');
          toast('Last line removed', 'info');
          return;

        case 'REMOVE_LINE':
          if (cmd.index < 0 || cmd.index >= cur.length) { toast('Line nahi mili', 'warn'); return; }
          store.dispatch({ type: 'SALE_LINE_REMOVE', payload: { index: cmd.index } });
          speakInLang(`Line ${cmd.index + 1} hata di`);
          toast(`Removed line #${cmd.index + 1}`, 'info');
          return;

        case 'UPDATE_QTY':
          store.dispatch({
            type: 'SALE_LINE_UPDATE',
            payload: { index: cmd.index, patch: { qty: cmd.qty, unit: cmd.unit, _needsQty: false, _implausibleConfirmed: false } }
          });
          speakInLang(`Line ${cmd.index + 1} update: ${cmd.qty} ${cmd.unit || ''}`);
          toast(`Updated qty to ${cmd.qty} ${cmd.unit || ''}`, 'success');
          return;

        case 'UPDATE_PRICE': {
          const patch = {
            unitPricePaise: cmd.unitPricePaise,
            lineTotalPaise: cmd.lineTotalPaise,
            _implausibleConfirmed: false
          };
          store.dispatch({ type: 'SALE_LINE_UPDATE', payload: { index: cmd.index, patch } });
          maybeTriggerRateMemory(cmd.index, cmd.valuePaise);
          speakInLang(`Rate ${formatINR(cmd.valuePaise)} set kiya`);
          toast(`Price updated to ${formatINR(cmd.valuePaise)}`, 'success');
          return;
        }

        case 'SET_CUSTOMER':
          customerName = cmd.customer;
          speakInLang(`Customer ${customerName}`);
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
          return;

        case 'QUERY_TODAY_SALES':
          showTodaySummary();
          return;

        case 'QUERY_STOCK': {
          const stock = store.get().stock || {};
          if (!cmd.itemId) {
            const count = Object.keys(stock).length;
            const msg = count ? `Stock mein ${count} items darj hain. Settings mein dekhein.` : 'Abhi stock khali hai. Delivery receive karein.';
            queryBanner = msg;
            speakInLang(msg);
            renderQueryBanner();
            return;
          }
          const it = items.find(x => x.id === cmd.itemId);
          const name = itemDisplayName(it, store.get().lang) || cmd.rawName || cmd.itemId;
          const entry = stock[cmd.itemId];
          const msg = entry ? `${name} stock mein ${formatStockEntry(entry)} bacha hai.` : `${name} ka stock record nahi hai (0).`;
          queryBanner = msg;
          speakInLang(msg);
          renderQueryBanner();
          return;
        }

        case 'FINALIZE': {
          const bill = buildBill(cur, items, { gstPercent: 0 });
          const blocked = bill.lines.some((l, idx) => evaluateLineGuard(l, l.totalPaise, items.find(x => x.id === l.itemId)).blockers.length > 0);
          if (!cur.length || !bill.complete || blocked) {
            toast('Pehle sabhi flagged/unpriced lines confirm karein', 'warn');
            speakInLang('Pehle sabhi lines ki matra aur rate confirm karein');
            return;
          }
          confirmAction = { type: 'FINALIZE_BILL', opts: { gstPercent: 0, customer: customerName.trim(), items, bill } };
          speakInLang(`Kul bill ${formatINR(bill.totalPaise)}. Kya pakka bill save karein?`);
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
          return;
        }
      }
    }

    const parsed = parseSale(text, { lex, index });
    if (!parsed.lines.length) {
      toast('Koi item samajh nahi aaya — naam aur matra bolein', 'warn');
      return;
    }

    const hydrated = hydrateLineWarnings(parsed.lines, parsed.warnings);
    const nextDraft = [...cur, ...hydrated];
    store.dispatch({ type: 'SALE_ADD', payload: { lines: nextDraft } });

    const preview = buildBill(hydrated, items, { gstPercent: 0 });
    const phrases = hydrated.map((l, i) => lineReadBackPhrase(l, preview.lines[i]?.totalPaise));
    const fullPreview = buildBill(nextDraft, items, { gstPercent: 0 });
    const readText = `${phrases.join('. ')}. Running total ${formatINR(fullPreview.totalPaise)}`;
    speakInLang(readText, readText);
  }
});

mountBill(document.getElementById('bill-mount'), store, {
  ...ctx,
  getCustomer: () => customerName,
  getAnnouncement: () => announcement,
  getRatePrompt: () => ratePrompt,
  onSetCustomer(name) {
    customerName = name;
  },
  async onAskCustomer() {
    await speaker.speak('Customer ka naam boliye', store.get().lang === 'en' ? 'en' : 'hi');
    const res = await recognizer.listen();
    if (res?.text) {
      customerName = res.text.trim();
      store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
    }
  },
  onUndo() {
    const cur = store.get().draftSale || [];
    if (!cur.length) return;
    store.dispatch({ type: 'SALE_LINE_REMOVE', payload: { index: cur.length - 1 } });
    toast('Last line removed', 'info');
  },
  onRequestClear() {
    const cur = store.get().draftSale || [];
    if (!cur.length) return;
    confirmAction = { type: 'CLEAR_DRAFT' };
    speakInLang('Pura bill cancel karein?');
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  },
  onRemoveLine(idx) {
    store.dispatch({ type: 'SALE_LINE_REMOVE', payload: { index: idx } });
    toast(`Removed line #${idx + 1}`, 'info');
  },
  onResolveK(idx, choice, val) {
    const patch = choice === 'qty'
      ? { qty: val, unit: store.get().draftSale?.[idx]?.unit || 'kg', _ambiguousK: null }
      : { qty: 1, unit: store.get().draftSale?.[idx]?.unit || 'kg', lineTotalPaise: val * 100, _ambiguousK: null };
    store.dispatch({ type: 'SALE_LINE_UPDATE', payload: { index: idx, patch } });
    const updated = store.get().draftSale?.[idx];
    if (updated) {
      const b = buildBill([updated], items, { gstPercent: 0 });
      speakInLang(lineReadBackPhrase(updated, b.lines[0]?.totalPaise));
    }
  },
  async onAskQty(idx) {
    const line = store.get().draftSale?.[idx];
    if (!line) return;
    await speaker.speak(`${line.rawName || line.itemId} kitna?`, 'hi');
    const res = await recognizer.listen();
    if (!res?.text) return;
    const lex = await ctx.resolveLex(res.text);
    const n = parseNumber(tokenize(res.text), 0, lex);
    if (n) {
      const qty = n.kForm ? n.value / 1000 : n.value;
      store.dispatch({ type: 'SALE_LINE_UPDATE', payload: { index: idx, patch: { qty, _needsQty: false } } });
    } else {
      toast('Matra samajh nahi aayi — number daalein', 'warn');
    }
  },
  onSetLineQty(idx, qty) {
    store.dispatch({
      type: 'SALE_LINE_UPDATE',
      payload: { index: idx, patch: { qty, _needsQty: false, _implausibleConfirmed: false } }
    });
  },
  onSetLineUnit(idx, unit) {
    store.dispatch({
      type: 'SALE_LINE_UPDATE',
      payload: { index: idx, patch: { unit } }
    });
  },
  onSetLinePrice(idx, pricePaise) {
    store.dispatch({
      type: 'SALE_LINE_UPDATE',
      payload: { index: idx, patch: { unitPricePaise: pricePaise, lineTotalPaise: null, _implausibleConfirmed: false } }
    });
    maybeTriggerRateMemory(idx, pricePaise);
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  },
  onConfirmFuzzy(idx) {
    store.dispatch({ type: 'SALE_LINE_UPDATE', payload: { index: idx, patch: { _fuzzyConfirm: false } } });
    toast('Item confirmed', 'success');
  },
  onConfirmImplausible(idx) {
    store.dispatch({ type: 'SALE_LINE_UPDATE', payload: { index: idx, patch: { _implausibleConfirmed: true } } });
    toast('Value confirmed', 'success');
  },
  onRequestSaveCustom(idx) {
    const line = store.get().draftSale?.[idx];
    if (!line) return;
    confirmAction = { type: 'SAVE_CUSTOM_ITEM', idx, line };
    speakInLang(`Kya ${line.rawName} ko custom item ke roop mein save karein?`);
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  },
  onSaveRate() {
    if (!ratePrompt) return;
    savePriceOverride(globalThis.localStorage, ratePrompt.itemId, ratePrompt.pricePaise);
    ctx.refreshItems();
    toast(`Saved custom rate for ${ratePrompt.name}`, 'success');
    ratePrompt = null;
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  },
  onSkipRate() {
    ratePrompt = null;
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  },
  onReadBackBill(bill, gstPercent) {
    const summary = bill.lines.map(l => lineReadBackPhrase(l, l.totalPaise)).join('. ');
    const gstPart = bill.gstPaise ? ` GST ${gstPercent}% shamil.` : '';
    speakInLang(`${summary}.${gstPart} Kul total ${formatINR(bill.totalPaise)}`);
  },
  onFinalize(opts) {
    confirmAction = { type: 'FINALIZE_BILL', opts };
    speakInLang(`Kul total ${formatINR(opts.bill.totalPaise)}. Kya bill save karein?`);
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  }
});

mountConfirm(document.getElementById('confirm-mount'), store, {
  ...ctx,
  getSheet() {
    if (!confirmAction) return null;
    if (confirmAction.type === 'CLEAR_DRAFT') {
      return {
        title: 'Pura Bill Cancel Karein? / Clear Draft Bill',
        bodyHtml: '<p>Sabhi draft lines hat jayengi.</p>',
        confirmLabel: 'Haan, Pura Bill Cancel Karein',
        readBackText: 'Kya pura bill cancel karein?',
        onConfirm() {
          store.dispatch({ type: 'SALE_CLEAR' });
          confirmAction = null;
          ratePrompt = null;
          toast('Draft bill cleared', 'info');
        },
        onCancel() {
          confirmAction = null;
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
        }
      };
    }

    if (confirmAction.type === 'VOID_SALE') {
      const s = confirmAction.sale;
      return {
        title: `Void Bill ${s.id}?`,
        bodyHtml: `<p>${escapeHtml(s.id)} (${escapeHtml(formatINR(s.totalPaise))}) ko VOID mark karein? Record bana rahega par totals mein nahi judega.</p>`,
        confirmLabel: 'Haan, Void Karein',
        readBackText: `Bill ${s.id} void karein?`,
        onConfirm() {
          store.dispatch({ type: 'SALE_VOID', payload: { saleId: s.id } });
          confirmAction = null;
          toast(`${s.id} marked VOID`, 'warn');
        },
        onCancel() {
          confirmAction = null;
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
        }
      };
    }

    if (confirmAction.type === 'SAVE_CUSTOM_ITEM') {
      const { idx, line } = confirmAction;
      return {
        title: `Custom Item Save Karein: "${line.rawName}"?`,
        bodyHtml: `<p>Saman: <strong>${escapeHtml(line.rawName)}</strong>, Unit: <strong>${escapeHtml(line.unit || 'pcs')}</strong></p>`,
        confirmLabel: 'Haan, Custom Item Save Karein',
        readBackText: `Kya ${line.rawName} ko catalog mein save karein?`,
        onConfirm() {
          const saved = saveCustomItem(globalThis.localStorage, {
            name: line.rawName,
            defaultUnit: line.unit || 'pcs',
            defaultPricePaise: line.unitPricePaise || null
          });
          ctx.refreshItems();
          store.dispatch({
            type: 'SALE_LINE_UPDATE',
            payload: { index: idx, patch: { itemId: saved.id, _unknownItem: false, _unknownAccepted: true } }
          });
          confirmAction = null;
          toast(`Saved custom item "${saved.names.hi[0]}"`, 'success');
        },
        onCancel() {
          confirmAction = null;
          store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
        }
      };
    }

    const { opts } = confirmAction;
    return {
      title: 'Bol-Bill Pakka Karein / Finalize Invoice',
      bodyHtml: `<p>Customer: <strong>${escapeHtml(opts.customer || 'Walk-in')}</strong> · GST: <strong>${escapeHtml(opts.gstPercent || 0)}%</strong> · Total: <strong>${escapeHtml(formatINR(opts.bill.totalPaise))}</strong></p>`,
      confirmLabel: 'Haan, Pakka Bill Save Karein',
      readBackText: `Kul total ${formatINR(opts.bill.totalPaise)}. Save karein?`,
      onConfirm() {
        store.dispatch({ type: 'SALE_FINALIZE', payload: opts });
        confirmAction = null;
        ratePrompt = null;
        customerName = '';
        toast('Bol-Bill saved!', 'success');
      },
      onCancel() {
        confirmAction = null;
        store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
      }
    };
  }
});

renderQueryBanner();
renderSalesHistory();
store.subscribe(renderSalesHistory);
