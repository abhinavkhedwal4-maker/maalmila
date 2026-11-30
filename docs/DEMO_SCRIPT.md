# MaalMila — 3-Minute Demo Video Script

**Target Duration:** 3:00 (180 seconds)  
**Setup Before Recording:** Open Chrome at `http://localhost:3000`. Optionally click **Load Demo Shop (Sharma Traders)** in Settings first so `PO-1` (`20 tel packet`, `10 chawal bori`, `15 sabun box`) is ready.

---

### 0:00 – 0:45 (45s) | Delivery Shortage Check (`pages/delivery.html`)
- **Visual:** Show landing headline (`"MaalMila: order, receive, bill, all by voice"`), jump into `/pages/delivery.html` with `PO-1` (`Sharma Traders`) selected.
- **Action:** Tap mic and speak (or type): `"tel 18 aaye ek packet damaged baaki sab theek"`
- **Narration:** "When wholesale stock arrives at a busy kirana shop, checking paper invoices against torn cartons is where money leaks. On MaalMila, the shopkeeper just speaks what arrived: `tel 18 aaye, ek packet damaged, baaki sab theek`. MaalMila keeps `chawal` and `sabun` full, computes `Order 20 | Aaya 18 | Kam 2 | Kharab 1`, reads the reconciliation back, and marks `PO-1` Partial — updating stock to 17 packets of oil."

### 0:45 – 1:15 (30s) | Claim Note & Supplier Accepts (`pages/claims.html` → `pages/supplier.html`)
- **Visual:** Switch to `/pages/claims.html`, tap **Create & Send Claim Note** → **Confirm & Send Claim** (`CL-1`). Show the `wa.me` WhatsApp share link. Open `/pages/supplier.html`.
- **Action:** On Supplier tab, speak `"haan manzoor hai"` (or tap **Accept / Manzoor**), then glance back at `/pages/claims.html`.
- **Narration:** "From a Partial delivery, one tap creates a formatted WhatsApp claim note (`2 missing, 1 damaged`) for Sharma Traders. In our simulated Supplier tab in the same browser, the wholesaler speaks `haan manzoor hai`, and the shopkeeper's Claims screen updates to `Accepted`."

### 1:15 – 2:30 (75s) | Bol-Bill: `8k` Question & Voice Corrections (`pages/bill.html`)
- **Visual:** Open `/pages/bill.html` (**4. Bol-Bill**).
- **Action 1:** Speak: `"8K paneer do kilo paneer"`
- **Narration:** "Now customer checkout with **Bol-Bill**. Look at `"8K paneer do kilo paneer"`: Hindi `"do"` can mean 2 or 'give', and `"8k"` could mean 8 kilos or ₹8,000. Bol-Bill never guesses silently — it shows an ambiguity chip and asks aloud: *8 kilo ya ₹8,000?*"
- **Action 2:** Tap **8 kilo**, then show the live receipt lines with `confirmed` + `demo price` + `Stock` chips and running INR total.
- **Action 3:** Speak voice corrections: `"paneer 3 kilo kar do"`, then `"doosra wala hatao"`, then `"aaj ki bikri kitni hui"` (or add `"2 kilo paneer do"` to show trailing `"do"` never becomes a number!).
- **Narration:** "The shopkeeper corrects the receipt hands-free — `'paneer 3 kilo kar do'`, `'doosra wala hatao'` — and Bol-Bill recalculates in exact integer paise and reads back the total."

### 2:30 – 2:45 (15s) | Printed Bill & WhatsApp Share
- **Visual:** Select 5% GST, tap **Confirm & Finalize Bill** → **Haan, Pakka Bill Save Karein**, then tap **Re-print** and show the escaped HTML invoice (plus WhatsApp share button and Soft-Void option).
- **Narration:** "Nothing saves without confirmation. Finalizing prints a clean GST invoice, updates remaining stock, and keeps a WhatsApp-ready bill."

### 2:45 – 3:00 (15s) | Docker Start & Honest Scope
- **Visual:** Terminal running `docker compose up --build` + `/pages/settings.html` showing `hi`/`en` verified and `kn`/`te`/`ta`/`mr`/`bn`/`gu` in `beta` (plus `/pages/language-check.html`).
- **Narration:** "Hindi and English tested; Kannada, Telugu, Tamil, Marathi, Bengali and Gujarati in beta. Zero API keys, zero runtime dependencies, integer paise math, and full typed fallback — running locally with one `docker compose up --build` command. That's MaalMila."
