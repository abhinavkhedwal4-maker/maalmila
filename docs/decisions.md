# MaalMila Engineering Decisions & Bug Log

## 1. Initial Scaffold Findings & Fixes (Phase 0–1)

### `js/nlp/numbers.js` implemented from scratch
- **Finding:** `js/nlp/numbers.js` was 0 bytes in the initial scaffold, while `js/nlp/parse-sale.js` already imported `parseNumber(tokens, i, lex)` expecting `{ value, start, next, kForm } | null` and dividing `q.value / 1000` when `kForm` is true.
- **Decision:** Implemented `isNumberToken(token, lex)` and `parseNumber(tokens, i, lex)` supporting ASCII & Indic digits, Indian comma grouping (`1,200`, `1,00,000`), `8k` / `2.5k` (`value: 8000, kForm: true`), single-word fractions, Indian prefix modifiers (`sawa`, `saadhe`, `paune` + native scripts), compound multipliers (`dedh sau` -> 150, `do hazaar paanch sau` -> 2500), and word tens+ones (`twenty five`, `ippattu aidu`, `iravai aidu`). Adjacent independent digit tokens (e.g. `20 18`) remain separate numbers.

### `js/nlp/normalize.js` Indian comma & trailing give-verb stripping
- **Decision:** Updated `tokenize` comma regex from `(\d),(?=\d{3}\b)` to `(\d),(?=\d{2,3}(?:,\d{3})*\b)` so Indian lakh formatting (`1,00,000`) normalizes alongside `1,200`.
- **Decision:** Added `stripTrailingGiveVerbs(tokens, lex)` to strip trailing give/order verbs (`do`, `dena`, `dijiye`, `bhejo`, `chahiye`, `mangwao`, plus `lex.verbs.order`) when the previous token is NOT a number, while preserving standalone single-token `"do"` (so a direct answer of `"2"` still parses) and preserving `"ek sau do"` (102). Applied in `parseSale`, `parseOrder`, and `parseReceipt`.

### Bug fix in `js/nlp/parse-sale.js`: fuzzy item match colliding with number tokens
- **Bug:** Running the Telugu fixture `"iravai aidu kilo ullipaya"` caused `matchAt` to fuzzy-match `"iravai"` (Telugu 20) against `"ravai"` (Tamil for `suji`, Levenshtein distance 1), producing a spurious 2nd line.
- **Fix:** In `parseSale` (and shared across `parseOrder` / `parseReceipt`), skip token indices already consumed by `parseNumber` (`numIdx`), and ignore fuzzy item matches (`m.fuzzy`) when the token is a known lexicon word (unit, currency, per-marker, stop word, or verb).

### Bug prevention in `lexicon/hi.json`: `ka`/`ke` removed from `per`
- **Finding:** `parseSale` treats any token in `lex.per` after a price as a per-unit price indicator (`unitPricePaise`). Having `"ka"` or `"ke"` in `per` would misclassify `"500 gram cheeni 25 rupaye ka"` (total ₹25) as ₹25/g.
- **Decision:** Kept `"ka"` / `"ke"` in `stop` instead of `per`, reserving `per` for true rate words (`per`, `prati`, `bhav`, `rate`, `hisab`).

### `package.json` test command on Node 24 / Windows
- **Finding:** `node --test tests/` failed in Node v24.15.0 on Windows with `Cannot find module '...\\tests'`.
- **Decision:** Set `"test": "node --test \"tests/*.test.js\""` in `package.json` so it works identically on Windows and Linux CI.

## 2. Language Verification Status
- **Verified (`hi`, `en`):** Core Hindi, Hinglish, and Indian English lexicons and fixtures are verified and actively tested end-to-end.
- **Unverified (`kn`, `te`, `ta`, `mr`, `bn`, `gu`):** All 6 regional language lexicons pass schema validation and their 10 hand-authored fixtures each, but are marked **`unverified`** in the UI and README because native-speaker review is required to confirm real-world Chrome Web Speech API transcriptions, regional unit slang, and colloquialisms. Words flagged in `"verify"` inside each lexicon JSON are printed by `tests/languages.test.js`.
- **Lexicon merging:** `lexiconLangsFor(selectedLang, transcript)` in `js/voice/lang-detect.js` merges ONLY `[effectiveLang, 'en', 'hi']`, never all 8 languages simultaneously, preventing cross-language number collisions (such as Gujarati `"be"` = 2 / `"chhe"` = is / `"so"`, Bengali `"noy"` = 9/not / `"tin"` = 3).

## 3. Store, Docker & Cleanup Decisions (Phase 2–6)

### `js/store.js` non-breaking enhancements
- **Decision:** Added `case 'RESET': return { ...init };` to support Settings "Reset All Data" cleanly, and allowed `SALE_FINALIZE` to read `p?.items || items` so live price overrides edited in Settings take effect immediately without recreating the store. Existing signatures and action contracts remain unchanged.

### Self-contained `nginx.conf`
- **Decision:** Placed a full top-level `nginx.conf` (including `events` and `http` blocks with `include /etc/nginx/mime.types;`, gzip, and `no-cache` headers for `.js`/`.json`) copied to `/etc/nginx/nginx.conf` in `Dockerfile`, avoiding duplicate `mime.types` warnings inside `conf.d/default.conf`.
- **Docker execution note:** `docker compose version` (v5.6.1) is installed, but the Docker Desktop Linux engine pipe (`//./pipe/dockerDesktopLinuxEngine`) was offline on this host during verification, so `docker compose up --build` could not be executed against a live daemon here. All static serving and module tests were verified directly via Node.js.

### Unused 0-byte root placeholders removed
- **Decision:** Removed empty 0-byte `main.js` and `style.css` files at the repository root, as the application uses `js/main.js` (with per-page `js/page-*.js` controllers) and modular `css/*.css` stylesheets.

## 4. Bol-Bill P0 / P1 / P2 Decisions

### `bottle` / `botal` unit & mid-clause `"do"` fix in `parse-sale.js`
- **Bug found by 46-sentence harness:** `"do packet namak aur ek bottle sauce"` emitted `NO_QTY` because `bottle`/`botal` was not in `hi.json`/`en.json` `units` (mapped to `pcs`), and `"paneer do kilo"` needed `(!GIVE_COLLISION_WORDS.has(t[n.start]) || !!parseUnit(t[n.next], lex))` so `"do"` before a unit still parses as qty 2 while `"paneer do"` stays `NO_QTY`.
- **Bug found in `parse-bill-command.js`:** `"price 560 kar do"` initially parsed trailing `"do"` as ₹2 because `stripTrailingGiveVerbs` was missing in `parseBillCommand`. Added `stripTrailingGiveVerbs` consistently to `parseBillCommand`.

### Stock tracking & soft-void reversibility in `js/store.js`
- **Decision:** Added `stock` map in base units (`g`, `ml`, `pcs`, or container units `packet`, `box`, `bag`). `RECEIPT_APPLY` computes delta from previous vs new usable (`received - damaged`) so editing a receipt never double-adds stock. `SALE_FINALIZE` records `stockDeducted` on the bill so `SALE_VOID` restores the exact deducted stock once while keeping the voided bill record excluded from `todaySalesSummary`.

## 5. Part 1 Language Status Single Source of Truth

### `data/language-status.json` & `scripts/gen-language-table.js`
- **Decision:** Created `data/language-status.json` as the single source of truth for all 8 languages (`hi`, `en` = `verified` with `voiceTested: true`; `kn`, `te`, `ta`, `mr`, `bn`, `gu` = `beta` with `voiceTested: false`). Never auto-promotes any language to `verified` — only a human edits `data/language-status.json` after reviewing exports from `pages/language-check.html`.
- **Public claim policy:** Replaced all `(unverified)` / `Unverified` strings across the UI, landing page, README, and DECK with `beta` / `verified` from `data/language-status.json`, using the single statement: `"Hindi and English tested; Kannada, Telugu, Tamil, Marathi, Bengali and Gujarati in beta."`

### 8-Language Voice Prompts (`data/voice-prompts.json` & `js/voice/noise-guard.js`)
- **Flagged `"verify": true` for native-speaker review:** All `kn`, `te`, `ta`, `mr`, `bn`, `gu` error prompts (`NO_SPEECH`, `LOW_CONFIDENCE`, `MIC_DENIED`, `NETWORK`, `UNSUPPORTED`, `ERROR`, `FALLBACK_HINT`) and their native-script `testSentence` equivalents in `data/voice-prompts.json` are marked `"verify": true` until reviewed by native speakers.



