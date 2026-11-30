# MaalMila Module & Data Contracts

## 1. Lexicon Schema (`lexicon/<lang>.json`)
```json
{
  "lang": "hi",
  "locale": "hi-IN",
  "numbers": { "ek": 1, "do": 2 },
  "multipliers": { "sau": 100, "hazaar": 1000, "lakh": 100000 },
  "fractions": { "aadha": 0.5, "dedh": 1.5, "dhai": 2.5 },
  "units": { "kilo": "kg", "bori": "bag" },
  "currency": ["rupaye", "rs", "₹"],
  "per": ["per", "prati", "bhav"],
  "stop": ["aur", "ka", "ke"],
  "verbs": {
    "sold": [], "order": [], "received": [],
    "damaged": [], "missing": [], "ok": [],
    "yes": [], "no": [], "undo": []
  },
  "verify": [],
  "collisions": []
}
```
Allowed unit codes: `kg`, `g`, `l`, `ml`, `pcs`, `dozen`, `packet`, `box`, `bag`.

## 2. Catalog Schema (`lexicon/items.json`)
Array of 60 items:
```json
{
  "id": "paneer",
  "names": { "hi": ["paneer", "पनीर"], "en": ["paneer"], "kn": [], "te": [], "ta": [], "mr": [], "bn": [], "gu": [] },
  "defaultUnit": "kg",
  "defaultPricePaise": 40000,
  "demoPrice": true
}
```

## 3. Core Exports & Signatures
- `js/nlp/lexicon-loader.js`: `LANGS`, `LOCALES`, `buildLexicon(files)`, `loadLexicon(langs, base)`, `loadItems(base)`
- `js/nlp/normalize.js`: `normalizeWord(w)`, `toAsciiDigits(s)`, `tokenize(text)`, `stripTrailingGiveVerbs(tokens, lex)`
- `js/nlp/numbers.js`: `isNumberToken(token, lex)`, `parseNumber(tokens, i, lex) -> { value, start, next, kForm } | null`
- `js/nlp/units.js`: `parseUnit(word, lex)`, `toBase({ qty, unit })`, `convert(qty, from, to)`, `formatQty(qty, unit)`
- `js/nlp/item-matcher.js`: `buildIndex(items)`, `matchAt(tokens, i, index)`
- `js/nlp/parse-sale.js`: `parseSale(text, { lex, index }) -> { lines, warnings }` (supports unknown items + mid-clause `"do"` guard)
- `js/nlp/parse-bill-command.js`: `parseBillCommand(text, { lex, index, draftLines }) -> { type, ... } | null` (`CANCEL_ALL`, `FINALIZE`, `UNDO`, `REMOVE_LINE`, `UPDATE_QTY`, `UPDATE_PRICE`, `SET_CUSTOMER`, `QUERY_TODAY_SALES`, `QUERY_STOCK`)
- `js/nlp/parse-order.js`: `parseOrder(text, { lex, index }) -> { supplier, lines, warnings }`
- `js/nlp/parse-receipt.js`: `parseReceipt(text, { lex, index, orderLines }) -> { lines, allOk, warnings }`
- `js/nlp/parse-ack.js`: `parseAck(text, { lex }) -> 'Accepted' | 'Disputed' | null`
- `js/domain/billing.js`: `formatINR(paise)`, `priceLine(line, items)`, `buildBill(lines, items, { gstPercent })`
- `js/domain/reconcile.js`: `keyOf(line)`, `reconcileLine(orderLine, receiptLine)`, `reconcile(orderLines, receipt)`, `fillOk(orderLines, receipt)`, `claimLines(lines)`
- `js/domain/money.js`: `toPaise(rupees)`, `fromPaise(paise)`, `addPaise(...vals)`, `calcGstPaise(subtotalPaise, gstPercent)`, `formatINR(paise)`
- `js/domain/catalog.js`: `loadPriceOverrides`, `savePriceOverride`, `clearPriceOverrides`, `loadCustomItems`, `saveCustomItem`, `clearCustomItems`, `mergeCatalogPrices`, `seedDemoPrices`, `itemDisplayName`
- `js/domain/sales-summary.js`: `todaySalesSummary(sales, items, nowMs)`, `formatStockEntry(entry)`, `checkLineStock(line, stock, item)`
- `js/domain/orders.js`: `openOrders(orders)`, `openOrder(orders)`, `orderById(orders, id)`
- `js/domain/claims.js`: `buildClaimMessage(claim, items)`, `whatsappClaimUrl(claim, items, phone)`
- `js/domain/invoice-render.js`: `escapeHtml(str)`, `renderBillHtml(bill, opts)`, `buildBillMessage(bill, opts)`, `whatsappBillUrl(bill, opts, phone)`, `renderClaimHtml(claim, items)`, `openPrintWindow(html)`
- `js/store.js`: `createStore(storage, items)` with actions `LANG_SET`, `ORDER_ADD`, `RECEIPT_APPLY`, `CLAIM_SEND`, `CLAIM_ACK`, `SALE_ADD`, `SALE_LINE_UPDATE`, `SALE_LINE_REMOVE`, `SALE_CLEAR`, `SALE_FINALIZE`, `SALE_VOID`, `STOCK_ADJUST`, `STOCK_SET`, `RESET`
- `js/voice/recognizer.js`: `voiceSupported`, `createRecognizer({ lang, minConfidence, onInterim })`
- `js/voice/speaker.js`: `hasVoiceFor(lang)`, `speak(text, lang, fallbackText)`, `stopSpeaking()`
- `js/voice/confirm-loop.js`: `classifyYesNo(transcript, lex)`, `confirm({ text, lex, speaker, recognizer, lang, yesBtn, noBtn })`
- `js/voice/noise-guard.js`: `mapVoiceError(code, opts)`, `createNoiseGuard()`
- `js/voice/lang-detect.js`: `detectScriptLang(text, selectedLang)`, `lexiconLangsFor(selectedLang, transcript)`
- `js/ui/*.js`: Each exports `mount(rootEl, store, ctx) -> unsubscribeFn`
