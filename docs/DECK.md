# MaalMila — Pitch Deck (Text Version)

---

## Slide 1: MaalMila (मालमिला)
**MaalMila: order, receive, bill, all by voice.**  
Voice-first order, delivery reconciliation, claim note, stock tracking, and customer billing (**Bol-Bill**) for Indian kirana stores.  
Runs locally in browser (`Vanilla ES Modules` + `localStorage`) via `docker compose up --build`. Zero API keys.

---

## Slide 2: The Problem
- Kirana shopkeepers manage **4 linked workflows** manually:
  1. Calling/WhatsApping wholesalers to place orders (no structured record of ordered qty).
  2. Receiving tempo deliveries in a noisy shop (shortages and torn packets go unrecorded or forgotten).
  3. Chasing suppliers for credit notes without a clear shortage/damage breakdown.
  4. Quick customer billing (**Bol-Bill**) with mixed Hindi/English quantities (`"dedh kilo"`, `"2 kilo paneer do"`, `"8k"`).
- Existing POS/accounting apps assume keyboard typing, desktop screens, or paid subscriptions.

---

## Slide 3: The Solution — MaalMila + Bol-Bill
One voice-first loop built around **accuracy before speed**:
1. **Order:** Speak `"Sharma Traders 20 tel packet 10 chawal bori"` -> structured PO after read-back.
2. **Delivery Check:** Speak `"tel 18 aaye ek packet damaged baaki sab theek"` -> 4-column table (`Order | Aaya | Kam | Kharab`) + adds usable qty to stock.
3. **Claim Note:** Auto-generated WhatsApp (`wa.me`) claim note + printable slip; supplier acknowledgement loop.
4. **Bol-Bill:** Live line-by-line receipt builder with explicit accuracy guards (`AMBIGUOUS_K`, `NO_PRICE`, `NO_QTY`, `UNKNOWN_ITEM`, `FUZZY_ITEM`, unit mismatch, implausible value check), voice corrections (`"paneer 3 kilo kar do"`, `"doosra wala hatao"`), rate memory, today's sales voice query, soft-void, GST %, printable invoice & WhatsApp bill.

---

## Slide 4: Competitors & Our Difference
Several digital tools serve Indian small businesses today (summarized strictly from what their public pages/listings claim):
- **Khatabook:** Digital *bahi-khata* ledger focused on tracking customer/supplier credit (*udhar*), payment reminders, and basic bookkeeping.
- **Vyapar:** Accounting, inventory, and GST billing/invoicing software for Indian SMEs across mobile and desktop.
- **Dukaan / Dukaan AI:** E-commerce storefront and catalog builder for merchants selling online.
- **DesiQR / BillZap:** Lightweight QR and quick digital billing tools for fast checkout.

**How MaalMila differs:**
1. **Delivery-check + Claim loop:** Connects what was ordered to what actually arrived, then generates a structured shortage/damage WhatsApp claim — closing the wholesale leak before checkout.
2. **Confirm-before-save trust design:** Every ambiguous phrase (`8k`), fuzzy match, missing unit/price, and final bill total triggers a visible chip and spoken read-back rather than silently guessing.

---

## Slide 5: Who It Is For & Market Opportunity
- **Primary Users:** Small & medium Indian kirana / general stores, plus local FMCG wholesalers & distributors receiving claims.
- **Estimated Market Size:** ~12–13 million kirana stores across India *(to verify: cite official retail census / IBEF / BCG report before final pitch)*.
- **Initial Beachhead:** Hindi/Hinglish and Indian-English speaking urban/semi-urban kirana owners using Android Chrome or shop-counter Chrome laptops *(to verify pilot conversion metrics)*.

---

## Slide 6: Technical Architecture & Measured Internal Fixtures
- **Zero-dependency Vanilla JS ES Modules:** Served by `nginx:alpine` on port 3000.
- **Deterministic NLP & Math:**
  - Script detection (`js/voice/lang-detect.js`) + scoped 3-lexicon merging (`[selected, en, hi]`).
  - Trailing give-verb stripping (`"2 kilo paneer do"` -> qty 2).
  - Integer paise arithmetic (`billing.js`, `money.js`) — never floats, never model-computed totals.
- **Internal Fixture Results:**
  - Bol-Bill 10-category harness (`tests/fixtures/bol-bill.json`): `46/46` (`n=46`, internal fixtures).
  - 8-language sale suite (`tests/fixtures/sentences.json`): `80/80` (`n=80`, internal fixtures).

---

## Slide 7: Dependencies, Costs & Availability Risks
| Dependency | Cost | Availability / Operational Risk | Mitigation in MaalMila |
| :--- | :--- | :--- | :--- |
| **Chrome Web Speech API** (`SpeechRecognition`) | Free (browser built-in) | Requires **internet** and Chromium browser; accuracy drops in loud shops or strong accents | Always-visible **typed input box**, `noise-guard` retry guidance, and `AMBIGUOUS_K` clarification chips |
| **Web Speech TTS** (`speechSynthesis`) | Free (browser built-in) | Missing voices for some regional languages or minimal OS installs | `speaker.js` detects missing voice and falls back cleanly to Hinglish text/voice with timeout guard |
| **Browser `localStorage`** | Free (local) | Device-local only; clearing browser data erases records | Print/WhatsApp export for bills & claims; soft-void preserves audit trail |
| **Google Fonts** (optional) | Free CDN | Unavailable offline | System sans/serif/mono font fallbacks in `tokens.css` |
| **Zero paid APIs / keys** | ₹0 | No vendor lock-in or quota exhaustion | No `.env` or secret keys required |

---

## Slide 8: Honest Status & Go-To-Market Plan
- **Language status ([`data/language-status.json`](../data/language-status.json)):** Hindi and English tested; Kannada, Telugu, Tamil, Marathi, Bengali and Gujarati in beta. Supplier side is **simulated in one browser** for the prototype.
- **Go-To-Market (Kirana + Wholesalers):**
  1. **Wholesaler-led distribution:** Wholesalers share MaalMila with their top 20–50 kirana retailers so incoming orders and shortage claims arrive structured on WhatsApp *(to verify pilot wholesaler retention)*.
  2. **Native-speaker lexicon sprints:** Partner with regional merchant associations using `/pages/language-check.html` to verify the 6 beta language packs in real shop noise.
