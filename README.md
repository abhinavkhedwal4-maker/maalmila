# MaalMila (मालमिला)

**Order. Receive. Bill. All by Voice.**  
A voice-first supplier ordering, delivery reconciliation, shortage/damage claim, stock loop, and customer billing (**Bol-Bill**) assistant built for Indian kirana shops.

![MaalMila](https://img.shields.io/badge/MaalMila-%E0%A4%AE%E0%A4%BE%E0%A4%B2%E0%A4%AE%E0%A4%BF%E0%A4%B2%E0%A4%BE-222D60?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-16845B?style=for-the-badge)
![Node](https://img.shields.io/badge/Node.js-%3E%3D20-FFB900?style=for-the-badge&logo=node.js&logoColor=17213F)
![Architecture](https://img.shields.io/badge/Stack-Vanilla%20JS%20%7C%20HTML5%20%7C%20Web%20Speech%20%7C%20Docker-222D60?style=for-the-badge)

> **Design Identity:** Deep Navy `#222D60` · Golden Yellow `#FFB900` · Warm Ivory `#FFFBF0` · Dark Text `#17213F` · Success Green `#16845B`

---

## The Problem

Indian kirana shopkeepers juggle fast counter sales and frequent supplier deliveries, often with disconnected tools or paper notes:

- **Manual supplier ordering:** Placing and tracking restock orders across suppliers takes time and is prone to missed items or quantities.
- **Difficulty checking delivered quantities:** Verifying every line item as stock arrives at the shop counter is slow during busy hours.
- **Missing or damaged goods:** Shortages (`Kam`) and damaged units (`Kharab`) are easy to lose track of if not reconciled line-by-line against the original order.
- **Complicated shortage claims:** Turning partial or damaged deliveries into clear claim notes and following up with suppliers creates extra friction.
- **Time-consuming customer billing:** Ringing up multi-item bills, checking unit vs. total prices, and handling mid-bill corrections slows checkout.
- **Fragmented stock tracking:** Keeping inventory, sales totals, and item balances accurate across restocks and customer bills requires tight loop discipline.

---

## Our Solution

**MaalMila** connects inbound supplier operations and outbound customer billing inside one voice-first workflow—with **read-back confirmation and accuracy guards before saving** so voice or parsing mistakes do not silently corrupt orders, stock, or bills.

```mermaid
flowchart LR
    A["1. Supplier Order\n(/pages/order.html)"] --> B["2. Delivery Reconciliation\n(/pages/delivery.html)"]
    B --> C["Stock Loop Update\n(received - damaged)"]
    B --> D["3. Shortage / Damage Claim\n(/pages/claims.html)"]
    D <--> E["Simulated Supplier Portal\n(/pages/supplier.html)"]
    C --> F["4. Customer Bol-Bill\n(/pages/bill.html)"]
    F --> C
    G["Guardrails & Read-Back\n(Ambiguity Checks + Confirm Before Save)"] -. protects .-> A
    G -. protects .-> B
    G -. protects .-> D
    G -. protects .-> F
```

---

## System Architecture

MaalMila runs as a lightweight client-side web application with zero required backend databases, API keys, or `.env` configuration—served via Docker or any static file server, with browser `localStorage` persistence and Chrome Web Speech (`SpeechRecognition`) plus typed-input fallback.

```mermaid
flowchart TB
    subgraph Client["Browser Client (Chrome / Chromium)"]
        UI["Frontend HTML Pages\n(/index.html, /pages/*.html)"]
        Voice["Voice Input\n(Web Speech API / SpeechRecognition)"]
        Typed["Typed-Input Fallback\n(Every Screen)"]
        Parser["Parsing & Normalization\n(Items, Units, Numbers, Corrections)"]
        Guards["Validation & Ambiguity Guards\n(AMBIGUOUS_K, Bounds, Confirm Read-Back)"]
        State["Application State & Domain Logic\n(Orders, Receipts, Stock, Claims, Bol-Bill, Queries)"]
        Storage["Browser localStorage\n(Orders, Stock, Claims, Sales, Settings)"]
        Share["Invoice & Claim Output\n(Printable Slips, wa.me WhatsApp Share)"]
    end

    subgraph Runtime["Hosting / Container Runtime"]
        Docker["Docker Compose\n(docker compose up --build -> :3000)"]
        Static["Static File Server\n(e.g. npx serve . -p 3000)"]
    end

    Docker -. serves .-> UI
    Static -. serves .-> UI
    Voice --> Parser
    Typed --> Parser
    UI <--> Voice
    UI <--> Typed
    Parser --> Guards
    Guards --> State
    State <--> Storage
    State --> Share
    Share --> UI
```

---

## Data Flow Across Modules

Every action flows through structured events/state transitions (`ORDER_ADD`, `RECEIPT_APPLY`, `CLAIM_SEND`, `CLAIM_ACK`, `SALE_VOID`) so stock balances, claim statuses, and sales records stay consistent.

```mermaid
flowchart TD
    PO["Purchase Order (ORDER_ADD)\nSupplier + Line Items"] --> DELIV["Delivery Check (RECEIPT_APPLY)\nOrder | Aaya | Kam | Kharab"]
    DELIV --> STOCK["Base-Unit Stock\n(+ received - damaged)"]
    DELIV -- "Partial / Shortage / Damage" --> CLAIM["Claim Note (CLAIM_SEND)\nPrint Slip + wa.me Share"]
    CLAIM -- "Accept / Dispute (CLAIM_ACK)" --> SUP["Supplier Portal\n(Same-Browser Simulation)"]
    SUP -- "Status Updates" --> CLAIM
    STOCK --> BILL["Bol-Bill Checkout\nItems, Rates, GST %, Warnings"]
    BILL -- "Completes Sale" --> STOCK
    BILL -- "Soft-Void (SALE_VOID)" --> STOCK
    BILL --> INV["Customer Invoice\nHTML-Escaped Print + wa.me"]
```

---

## Five Core Modules

### 1. Supplier Order (`/pages/order.html`)
- **Purpose:** Capture supplier purchase orders quickly by voice or text.
- **User problem:** Writing down multi-item supplier orders manually is slow and leaves room for missing supplier names or unclear quantities.
- **Voice interaction example:** `"Sharma Traders 20 tel packet 10 chawal bori 15 sabun box"`
- **Processing logic:** Extracts supplier name (explicitly prompting if missing), parses item quantities and pack/unit terms, and reads back parsed lines for confirmation before committing `ORDER_ADD`.
- **Result:** A confirmed purchase order ready for delivery reconciliation.

### 2. Delivery Check & Stock Loop (`/pages/delivery.html`)
- **Purpose:** Reconcile incoming deliveries against purchase orders and update inventory.
- **User problem:** Checking what actually arrived (`Aaya`), what was short (`Kam`), and what arrived damaged (`Kharab`) is error-prone when items are partially fulfilled.
- **Voice interaction example:** `"tel 18 aaye ek packet damaged baaki sab theek"`
- **Processing logic:** Matches arrived and damaged quantities per line, prompts `"kitna aaya?"` or supports `"Baaki sab theek"` (`fillOk`) for remaining lines, calculates `received - damaged` to update base-unit stock, and marks the delivery `Complete` or `Partial` (`RECEIPT_APPLY`).
- **Result:** Accurate reconciled table (`Order | Aaya | Kam | Kharab`), updated stock levels, and clear partial/complete status.

### 3. Claim Note & Simulated Supplier Portal (`/pages/claims.html` & `/pages/supplier.html`)
- **Purpose:** Generate shortage/damage claim notes for `Partial` deliveries and preview supplier responses.
- **User problem:** Following up on short or damaged deliveries takes extra formatting and back-and-forth.
- **Voice interaction example:** On the simulated supplier side: `"haan manzoor hai"` or `"nahi galat hai"` (or tapping **Accept** / **Dispute**).
- **Processing logic:** Creates a claim note (`CLAIM_SEND`) with printable slip and one-click `wa.me` WhatsApp sharing; the simulated supplier view (`/pages/supplier.html`) processes voice or button acknowledgement (`CLAIM_ACK`) via `localStorage` and reflects status changes live on the Claims page.
- **Result:** Shareable/printable claim slip and live status tracking between the claim and simulated supplier portal.

### 4. Bol-Bill Customer Billing & Voice Queries (`/pages/bill.html`)
- **Purpose:** Build customer bills live by voice, apply corrections, run stock/sales voice queries, and share/print receipts.
- **User problem:** Counter billing slows down when adding items, fixing mistakes mid-entry, checking remaining stock or daily sales, or worrying about misheard numbers.
- **Voice interaction example:** Adding items, saying `"paneer 3 kilo kar do"`, `"doosra wala hatao"`, `"price 560 kar do"`, `"undo"`, `"pura bill cancel"`, or asking `"aaj ki bikri kitni hui?"` / `"paneer kitna bacha hai?"`.
- **Processing logic:** Runs voice parsing through accuracy guards (`AMBIGUOUS_K`, `NO_PRICE`, `NO_QTY`, `UNKNOWN_ITEM`, `FUZZY_ITEM`, unit mismatch, implausible value checks `>100 kg` or `>₹50,000`, trailing `"do"` guard), supports rate memory (`"is rate ko save karun?"`), non-blocking stock warnings, GST %, recent bill actions (re-print, re-share, soft-void via `SALE_VOID`), and HTML-escaped invoice generation + WhatsApp (`wa.me`) share.
- **Result:** Verified customer bill, updated stock/sales records, and printable/shareable invoice.

### 5. Settings & Catalog Controls (`/pages/settings.html`)
- **Purpose:** Configure language, view stock levels, manage catalog prices, and load/reset demo state.
- **User problem:** Shopkeepers and testers need a fast way to switch languages, inspect stock, customize placeholder prices, or reset test data.
- **Voice interaction example:** Configured via UI controls (language picker, stock levels card, editable demo vs. custom catalog prices, **Load Demo Shop (Sharma Traders)**, and **Reset All Data**).
- **Processing logic:** Persists selected language, custom vs. `demo price` catalog entries, and demo/reset actions in browser storage.
- **Result:** Clean shop configuration and repeatable demo or reset states.

---

## End-to-End User Journey

```mermaid
sequenceDiagram
    autonumber
    actor Shopkeeper
    participant Input as Voice (SpeechRecognition) / Typed Input
    participant Parser as Parser & Unit/Number Normalizer
    participant Guard as Validation & Ambiguity Guard
    participant UI as Read-Back & Confirmation UI
    participant Store as State & localStorage
    participant Dash as Updated View / Dashboard

    Shopkeeper->>Input: Speaks or types order / delivery / bill / query
    Input->>Parser: Raw transcript or text
    Parser->>Guard: Structured candidate lines / intent
    alt Ambiguous, Incomplete, or Out-of-Bounds
        Guard-->>UI: Flag issue (e.g. AMBIGUOUS_K, NO_PRICE, missing supplier)
        UI-->>Shopkeeper: Prompt clarification or confirm guard
        Shopkeeper->>Input: Clarifies / corrects / confirms
        Input->>Parser: Refined input
        Parser->>Guard: Re-validated candidate
    end
    Guard-->>UI: Read-back summary & totals
    Shopkeeper->>UI: Confirms save
    UI->>Store: Commit state transition (e.g. ORDER_ADD / RECEIPT_APPLY / SALE)
    Store-->>Dash: Recompute stock, claims, bills, and summaries
    Dash-->>Shopkeeper: Display updated state, print slip, or wa.me share
```

---

## Voice Intelligence and Accuracy

Voice input in a busy shop is noisy and idiomatic. MaalMila focuses on **explicit ambiguity handling and confirmation before saving** rather than silently guessing:

- **Hindi & Hinglish support:** Handles spoken/typed Hindi, Hinglish, and Indian English phrasing across workflows.
- **Number & quantity interpretation:** Parses quantities, decimals/fractions, and rupee amounts while scoping active lexicons (`[selectedLang, 'en', 'hi']`) at parse time to avoid cross-language number collisions.
- **Unit normalization:** Normalizes units and pack terms (such as `kilo`, `packet`, `bori`, `box`) and checks for unit mismatches.
- **Ambiguous expression detection:** Catches expressions like `"8K paneer do kilo paneer"` (`AMBIGUOUS_K`) where `8K` could mean **8 kilograms** or **₹8,000**, as well as `NO_PRICE`, `NO_QTY`, `UNKNOWN_ITEM`, `FUZZY_ITEM`, implausible values (`>100 kg` or `>₹50,000`), and trailing `"do"` ambiguity.
- **Voice corrections:** Supports mid-flow adjustments such as `"paneer 3 kilo kar do"`, `"doosra wala hatao"`, `"price 560 kar do"`, `"undo"`, and `"pura bill cancel"`, plus rate memory prompts (`"is rate ko save karun?"`).
- **Read-back confirmation & typed fallback:** Reads back parsed items/totals before saving, and keeps a typed-input box visible on every screen when speech recognition is unavailable or noisy.

### Ambiguity Guard Decision Flow

```mermaid
flowchart TD
    Start["Parsed Voice / Typed Input"] --> CheckAmb{"Ambiguous or Incomplete?\n(e.g. '8K' kg vs ₹8,000,\nNO_PRICE, NO_QTY, trailing 'do')"}
    CheckAmb -- Yes --> Prompt["Show Guard Prompt\n(e.g. '8 kilo ya ₹8,000?')"]
    Prompt --> UserClarify["Shopkeeper Clarifies or Edits"]
    UserClarify --> Start
    CheckAmb -- No --> CheckBounds{"Item / Unit / Bounds Valid?\n(Known item, unit match,\n<=100 kg, <=₹50,000)"}
    CheckBounds -- Warning / Mismatch --> Warn["Flag Warning / Fuzzy Match\n& Show Read-Back"]
    CheckBounds -- Valid --> ReadBack["Read-Back Summary & Total"]
    Warn --> Confirm{"Shopkeeper Confirms Save?"}
    ReadBack --> Confirm
    Confirm -- Yes --> Save["Save & Update State"]
    Confirm -- No / Undo --> Adjust["Apply Correction / Undo / Cancel"]
```

---

## Multilingual Support

Status is tracked in `data/language-status.json` (with table generation via `scripts/gen-language-table.js` and live mic/typed testing in `/pages/language-check.html`). Only `[selectedLang, 'en', 'hi']` are merged at parse time to prevent cross-language number collisions.

> **Important distinction:** **Internal fixture pass** means lexicon and test fixtures passed in automated/internal checks; **Voice tested** indicates live voice testing has been recorded (`Yes` vs. `No` awaiting native-speaker voice testing).

| Code | Language | Locale | Status | Voice Tested | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `hi` | हिन्दी / Hinglish | `hi-IN` | **verified** | Yes | Devanagari and Latin Hinglish spellings verified on internal fixtures. |
| `en` | English (India) | `en-IN` | **verified** | Yes | Indian English kirana items and currency verified on internal fixtures. |
| `kn` | ಕನ್ನಡ (Kannada) | `kn-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `te` | తెలుగు (Telugu) | `te-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `ta` | தமிழ் (Tamil) | `ta-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `mr` | मराठी (Marathi) | `mr-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `bn` | বাংলা (Bengali) | `bn-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |
| `gu` | ગુજરાતી (Gujarati) | `gu-IN` | **beta** | No | Lexicon and 10 internal fixtures pass; needs native-speaker voice test. |

```mermaid
xychart-beta
    title "Internal Fixture Results (Passed / Total Fixtures)"
    x-axis ["Bol-Bill Harness (n=46)", "Multilingual Sentences (n=80)"]
    y-axis "Pass Rate (%)" 0 --> 100
    bar [100, 100]
```

---

## Testing and Quality Assurance

Automated tests run via `npm test` (requires **Node.js >= 20**). Current fixture results reflect **internal test fixtures**—not independent real-world benchmarks or field trials with live shop noise:

| Test Suite / Fixture File | Passed | Total | Pass Rate | Scope Notes |
| :--- | :---: | :---: | :---: | :--- |
| **Bol-Bill Accuracy Harness** (`tests/fixtures/bol-bill.json`) | `46` | `46` | `100%` | Covers 10 categories: Hinglish, English, mixed scripts, repeated items, per-kilo vs. total, ambiguous `8k`, decimals/fractions, units, fuzzy collisions, and `"do"` ambiguity. |
| **Multilingual Sale Fixtures** (`tests/fixtures/sentences.json`) | `80` | `80` | `100%` | 10 internal fixtures per language across the 8 configured language codes. |

---

## Competitor Differentiation

Established tools in the Indian kirana/SMB space serve distinct workflows (summarized from their public positioning):

| Tool | Primary Focus | How MaalMila Differs |
| :--- | :--- | :--- |
| **Khatabook** | Digital ledger (*bahi-khata*) for customer/supplier credit (*udhar*), payment reminders, and basic bookkeeping. | Connects inbound supplier delivery reconciliation, shortage/damage claims, stock updates, and voice customer billing (**Bol-Bill**) in one loop. |
| **Vyapar** | GST billing, invoicing, inventory, and accounting software for Indian SMEs across desktop and mobile. | Built voice-first around spoke/typed kirana orders, line-by-line delivery reconciliation, and read-back confirmation before saving. |
| **Dukaan / Dukaan AI** | Storefront and catalog builder for launching online stores and managing online orders. | Focuses on counter billing, inbound supplier reconciliation, and shortage claims rather than starting from an online storefront. |
| **DesiQR / BillZap** | Lightweight QR/digital billing and quick invoicing for fast checkout. | Pairs voice billing (**Bol-Bill**) with inbound purchase order and partial/damaged delivery claim workflows. |

---

## Installation and Quick Start

### Option A: Docker (Zero API Keys, Zero `.env`)

```bash
docker compose up --build
```

Then open [http://localhost:3000](http://localhost:3000).

### Option B: Any Static File Server

Serve the repository root (for example with `npx serve . -p 3000`) and open `/index.html`. No build step, bundler, runtime `npm` dependencies, or `.env` configuration are required.

### Run Automated Tests

Requires **Node.js >= 20**:

```bash
npm test
```

---

## Limitations and Future Roadmap

### Known Limitations
- **Chrome Web Speech API & Internet Requirement:** `SpeechRecognition` depends on Chrome/Chromium and internet connectivity; a typed-input fallback is always provided on every page.
- **Simulated Supplier Side:** Supplier acknowledgement (`/pages/supplier.html`) is simulated in the same browser via `localStorage` for demo and testing rather than connected to external supplier accounts.
- **Placeholder Demo Prices:** Starter prices in `lexicon/items.json` are placeholder values marked `demo price` in the UI until customized by the shopkeeper.
- **Accent & Ambient Noise Variance:** Speech recognition accuracy can vary with shop background noise, speaker accent, and browser ASR output.
- **Beta Languages Need Native Voice Testing:** `kn`, `te`, `ta`, `mr`, `bn`, and `gu` pass internal fixtures but still require native-speaker voice testing (use `/pages/language-check.html` to test and export updated status JSON).

### Roadmap Directions
- Expand native-speaker voice testing and coverage across beta Indian languages (`kn`, `te`, `ta`, `mr`, `bn`, `gu`).
- Expand edge-case test fixtures for noisy/conversational voice commands and multi-item billing flows.
- Explore richer export/reporting and multi-device sync options while preserving zero-friction local/offline-friendly defaults.

---

## Contribution and License

1. Fork the repository and create a feature or fix branch.
2. Run the app locally (via Docker or a static server) and run `npm test` (Node.js >= 20) to verify changes.
3. If updating language support or fixtures, run `/pages/language-check.html` and keep `data/language-status.json` and `tests/fixtures/` consistent.
4. Open a pull request with a clear summary of changes and test results.

**License:** MIT — see [LICENSE](LICENSE).
