# MaalMila Architecture

## Design Goals
- **Zero runtime dependencies:** Vanilla JavaScript ES modules served directly as static files by `nginx:alpine`.
- **Deterministic math:** All currency is stored and calculated in **integer paise** (`js/domain/billing.js`, `js/domain/money.js`); no floating-point currency values and no LLM/model arithmetic.
- **Confirm-before-save:** Every state mutation (`ORDER_ADD`, `RECEIPT_APPLY`, `CLAIM_SEND`, `CLAIM_ACK`, `SALE_FINALIZE`) requires explicit confirmation via spoken read-back (`confirm-loop.js`) or an on-screen Confirm button (`confirm-sheet.js`).
- **Offline/noise resilience:** Typed input is always present alongside the microphone (`js/ui/mic-button.js`), and `js/voice/noise-guard.js` maps `NO_SPEECH`, `LOW_CONFIDENCE`, `MIC_DENIED`, `NETWORK`, and `UNSUPPORTED` errors to clear prompts and fallback suggestions.

## Directory Layout
```text
├── index.html                  # Editorial landing page + live claim-note demo
├── pages/                      # 6 app pages (order, delivery, claims, bill, supplier, settings)
├── css/                        # tokens -> base -> components -> app / landing
├── assets/img/                 # Custom SVG line-art (no third-party branding)
├── lexicon/                    # 8 language lexicons + 60-item catalog + unit definitions
├── js/
│   ├── nlp/                    # Pure deterministic parsers (no DOM dependency)
│   ├── domain/                 # Billing (paise), reconciliation, claims, catalog, HTML print
│   ├── voice/                  # Web Speech recognizer, TTS speaker, noise-guard, confirm-loop, lang-detect
│   ├── ui/                     # Reusable mounted components subscribed to store
│   ├── store.js                # Redux-style localStorage store
│   ├── shared.js / main.js     # App shell, nav, lexicon/item bootstrap
│   ├── page-*.js               # Per-page flow controllers
│   └── landing/*.js            # Progressive-enhancement landing scripts
└── tests/                      # node:test suites + 80 hand-written sentence fixtures
```

## NLP & Disambiguation Pipeline
1. **Script & Lexicon Selection (`js/voice/lang-detect.js`):**
   - In `auto` mode, inspects Unicode script blocks (Devanagari, Kannada, Telugu, Tamil, Bengali, Gujarati) and picks the matching lexicon; Latin falls back to the active language.
   - Merges **only** `[effectiveLang, 'en', 'hi']` via `buildLexicon` to prevent cross-language number collisions.
2. **Normalization (`js/nlp/normalize.js`):**
   - NFC + lowercase + Indic-to-ASCII digit conversion (`१२३` -> `123`).
   - Indian comma grouping (`1,00,000` -> `100000`) and unit splitting (`2kg` -> `2 kg`, preserving `8k`).
   - `stripTrailingGiveVerbs(tokens, lex)` strips trailing Hindi/regional imperative verbs (`do`, `dena`, `dijiye`, `bhejo`, `chahiye`, `mangwao`, `lex.verbs.order`) when preceded by a non-number, so `"2 kilo paneer do"` parses as `qty: 2` rather than a trailing `2`.
3. **Number & Item Extraction (`numbers.js`, `units.js`, `item-matcher.js`):**
   - Compound Indian numbers (`dedh sau`, `do hazaar paanch sau`, `saadhe teen`, `paune do`), tens+ones (`twenty five`, `ippattu aidu`), and `8k` (`kForm: true`, `value: 8000`).
   - Longest exact match first, then 1-typo Levenshtein fuzzy match for 5+ letter words, guarded against matching tokens already consumed by numbers or lexicon stopwords/units/verbs.
4. **Domain Parsers (`parse-order.js`, `parse-receipt.js`, `parse-sale.js`, `parse-ack.js`):**
   - `parseSale` flags `AMBIGUOUS_K` on `8k` (`asQty: 8`, `asRupees: 8000`) so the UI asks `"8 kilo ya ₹8,000?"`.
   - `parseReceipt` handles `"tel 18 aaye ek packet damaged baaki sab theek"`, `"20 mein se 18 aaye"` (last wins), damaged with 2 numbers `[received, damaged]`, and standalone damage attached to the last mentioned item.

## State & Persistence (`js/store.js`)
- Persisted under `localStorage["maalmila:v1"]` (`{ lang, orders, claims, sales, draftSale, seq }`).
- Catalog price overrides live under `localStorage["maalmila:prices:v1"]` (`js/domain/catalog.js`).
- Supplier acknowledgement (`pages/supplier.html`) reads and writes the same localStorage key in one browser to simulate two-party workflow without a backend.
