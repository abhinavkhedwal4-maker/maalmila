# MaalMila (मालमिला)

**MaalMila: order, receive, bill, all by voice.**  
Voice-first order, delivery reconciliation, shortage/damage claim, stock loop, and customer billing (**Bol-Bill**) for Indian kirana shops.

## Quick Start

### Option A: Docker (Zero API Keys, Zero `.env`)
```bash
docker compose up --build
```
Open [http://localhost:3000](http://localhost:3000).

### Option B: Any Static File Server
Serve the repository root (for example `npx serve . -p 3000`) and open `/index.html`. No build step, no bundler, no npm runtime dependencies, and no environment variables are required (`.env.example` confirms this).

### Run Automated Tests
Requires Node.js >= 20:
```bash
npm test
```

## Core End-to-End Flow
1. **1. Order (`/pages/order.html`)**: Speak or type a supplier purchase order (e.g. `"Sharma Traders 20 tel packet 10 chawal bori 15 sabun box"`). Missing supplier names are prompted explicitly; lines are read back before saving (`ORDER_ADD`).
2. **2. Delivery Check (`/pages/delivery.html`)**: Speak or type what arrived (e.g. `"tel 18 aaye ek packet damaged baaki sab theek"`). Unmentioned lines prompt `"kitna aaya?"` or `"Baaki sab theek"` (`fillOk`). Reconciles `Order | Aaya | Kam | Kharab`, updates base-unit stock (`received - damaged`), and marks `Complete` or `Partial` (`RECEIPT_APPLY`).
3. **3. Claim Note (`/pages/claims.html`)**: Generates a shortage/damage claim note for `Partial` deliveries with one-click WhatsApp share (`wa.me`) and printable slip (`CLAIM_SEND`).
4. **Supplier Portal (`/pages/supplier.html`)**: **Simulated in the same browser** for demo & testing. Suppliers can speak (`"haan manzoor hai"` / `"nahi galat hai"`) or tap **Accept** / **Dispute** (`CLAIM_ACK`), updating status live on the shopkeeper's Claims page.
5. **4. Bol-Bill (`/pages/bill.html`)**: Live voice receipt builder with accuracy guards (`AMBIGUOUS_K` `"8 kilo ya ₹8,000?"`, `NO_PRICE`, `NO_QTY`, `UNKNOWN_ITEM`, `FUZZY_ITEM`, unit mismatch, implausible values `>100 kg` or `>₹50,000`, trailing `"do"` guard), voice corrections (`"paneer 3 kilo kar do"`, `"doosra wala hatao"`, `"price 560 kar do"`, `"undo"`, `"pura bill cancel"`), rate memory (`"is rate ko save karun?"`), voice queries (`"aaj ki bikri kitni hui?"`, `"paneer kitna bacha hai?"`), recent bills with re-print / re-share / soft-void (`SALE_VOID`), non-blocking stock warnings, GST %, and HTML-escaped invoice + WhatsApp share.
6. **Settings (`/pages/settings.html`)**: Language picker, Stock levels card, editable demo vs custom catalog prices, **Load Demo Shop (Sharma Traders)**, and **Reset All Data**.

## Language Status & Internal Fixture Results
Hindi and English tested; Kannada, Telugu, Tamil, Marathi, Bengali and Gujarati in beta.  
Status is maintained in [`data/language-status.json`](data/language-status.json) and rendered via [`scripts/gen-language-table.js`](scripts/gen-language-table.js). Only `[selectedLang, 'en', 'hi']` are merged at parse time to prevent cross-language number collisions.

- **Bol-Bill Accuracy Harness (`tests/fixtures/bol-bill.json`):** `46/46` (`100%`, sample size `n=46`, internal fixtures) across 10 categories (Hinglish, English, mixed scripts, repeated items, per-kilo vs total, ambiguous `8k`, decimals/fractions, units, fuzzy collisions, and `"do"` ambiguity).
- **Multilingual Sale Fixtures (`tests/fixtures/sentences.json`):** `80/80` (`100%`, sample size `n=80`, 10 per language, internal fixtures).

| Code | Language | Locale | Status | Voice Tested | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `hi` | हिन्दी / Hinglish (Hindi / Hinglish) | `hi-IN` | **verified** | Yes | Devanagari and Latin Hinglish spellings verified on internal fixtures. |
| `en` | English (India) (English (India)) | `en-IN` | **verified** | Yes | Indian English kirana items and currency verified on internal fixtures. |
| `kn` | ಕನ್ನಡ (Kannada) | `kn-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `te` | తెలుగు (Telugu) | `te-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `ta` | தமிழ் (Tamil) | `ta-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `mr` | मराठी (Marathi) | `mr-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `bn` | বাংলা (Bengali) | `bn-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `gu` | ગુજરાતી (Gujarati) | `gu-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |

Use `/pages/language-check.html` to test each language live by mic or typed input and export updated status JSON.

## Competitors & How MaalMila Differs
Indian kirana and SMB merchants already have established software options (described below strictly by what their own public pages/listings describe):
- **Khatabook:** Digital ledger (*bahi-khata*) focused on recording customer/supplier credit (*udhar*) balances, payment reminders, and basic business bookkeeping.
- **Vyapar:** GST billing, invoicing, inventory, and accounting software for Indian SMEs across desktop and mobile.
- **Dukaan / Dukaan AI:** Storefront and catalog builder helping merchants launch online stores and manage online orders.
- **DesiQR / BillZap:** Lightweight QR/digital billing and quick-invoicing tools aimed at fast counter checkout.

**Our difference:** Rather than starting from typed catalogs or online storefronts, MaalMila connects **inbound supplier delivery reconciliation + shortage/damage WhatsApp claims** with **Bol-Bill** outbound invoicing inside one voice loop, paired with a **confirm-before-save trust design** (every parsed item, ambiguity like `8k`, and rupee total is flagged and read back before saving).

## Known Limitations
- **Internet required for Chrome Web Speech API:** `SpeechRecognition` requires Chromium/Chrome and internet access. A typed-input fallback is always visible on every screen.
- **Simulated supplier side:** Supplier acknowledgement (`pages/supplier.html`) runs in the same browser via `localStorage`.
- **Demo prices:** Starter prices in `lexicon/items.json` are placeholder values flagged `demo price` in the UI until customized.
- **Accent & ASR variance:** Recognition quality varies by ambient shop noise, accent, and Chrome ASR output.

## License
MIT — see [LICENSE](LICENSE).
