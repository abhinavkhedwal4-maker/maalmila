import { bootPage } from './shared.js';
import { loadLexicon } from './nlp/lexicon-loader.js';
import { lexiconLangsFor } from './voice/lang-detect.js';
import { parseSale } from './nlp/parse-sale.js';
import { formatINR } from './domain/billing.js';
import { escapeHtml } from './domain/invoice-render.js';
import { createNoiseGuard, PROMPTS } from './voice/noise-guard.js';
import { voiceSupported } from './voice/recognizer.js';

const STORAGE_KEY = 'maalmila:lang-checks:v1';

const ctx = await bootPage('settings');
const { index, recognizer, speaker, toast } = ctx;
const guard = createNoiseGuard();

let voicePrompts = {};
try {
  const res = await fetch('/data/voice-prompts.json');
  if (res.ok) voicePrompts = await res.json();
} catch {}

function loadChecks() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveChecks(map) {
  try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(map)); } catch {}
}

let checks = loadChecks();
let exportedJson = '';

async function evaluateSentence(langCode, text) {
  const lex = await loadLexicon(lexiconLangsFor(langCode, text), '/lexicon/');
  const parsed = parseSale(text, { lex, index });
  const line = parsed.lines[0] || null;
  checks[langCode] = {
    ...(checks[langCode] || {}),
    transcript: text,
    parsed: line,
    warnings: parsed.warnings.map(w => w.code),
    testedAt: new Date().toISOString()
  };
  saveChecks(checks);

  if (line && speaker?.speak) {
    const fallback = `${line.qty} ${line.unit || ''} ${line.rawName || line.itemId}, ${formatINR(line.lineTotalPaise)}`;
    speaker.speak(fallback, langCode, fallback);
  }
  render();
}

function buildExportPayload() {
  const today = new Date().toISOString().slice(0, 10);
  return ctx.languageStatus.map(entry => {
    const rec = checks[entry.code];
    if (!rec || !rec.verdict) return entry;
    const isOk = rec.verdict === 'right';
    return {
      ...entry,
      status: isOk ? 'verified' : 'beta',
      voiceTested: rec.source === 'voice' ? isOk : entry.voiceTested,
      testedOn: `${today} via language-check.html (${rec.source || 'typed'})`,
      notes: isOk
        ? `Human check: looks right ("${rec.transcript || ''}")`
        : `Human check flagged wrong ("${rec.transcript || ''}")`
    };
  });
}

function render() {
  const el = document.getElementById('lang-check-mount');
  if (!el) return;

  el.innerHTML = `
    <div class="section-head-row">
      <div>
        <strong>Progress:</strong> ${Object.values(checks).filter(c => c.verdict).length} / ${ctx.languageStatus.length} reviewed
      </div>
      <div class="sheet-actions">
        <button type="button" class="btn btn-primary" id="btn-export-json">Export results (JSON)</button>
        <button type="button" class="btn btn-secondary" id="btn-clear-checks">Clear checks</button>
      </div>
    </div>

    ${exportedJson ? `
      <section class="card-box">
        <div class="card-head">
          <strong>Exported language-status.json draft</strong>
          <button type="button" class="btn-mini" id="btn-download-json">Download JSON</button>
        </div>
        <pre class="claim-preview">${escapeHtml(exportedJson)}</pre>
      </section>
    ` : ''}

    <div class="lang-check-grid">
      ${ctx.languageStatus.map(lang => {
        const vp = voicePrompts[lang.code] || {};
        const sample = vp.testSentence || '२ किलो पनीर ५६० रुपये';
        const rec = checks[lang.code] || {};
        const line = rec.parsed;
        return `
          <article class="card-box lang-check-card" data-lang="${escapeHtml(lang.code)}">
            <div class="card-head">
              <div>
                <strong>${escapeHtml(lang.nativeLabel)}</strong>
                <span class="muted">(${escapeHtml(lang.label)} · <code>${escapeHtml(lang.locale)}</code>)</span>
              </div>
              <span class="badge ${lang.status === 'verified' ? 'badge-ok' : 'badge-warn'}">
                ${lang.status === 'verified' ? '✓ verified' : `⚠ ${escapeHtml(lang.status)}`}
              </span>
            </div>

            <p class="muted">Test sentence: <strong class="native-sample">${escapeHtml(sample)}</strong></p>

            <div class="sheet-actions">
              <button type="button" class="btn btn-secondary lc-mic-btn" data-lang="${escapeHtml(lang.code)}" ${voiceSupported ? '' : 'disabled'}>
                Mic (${escapeHtml(lang.locale)})
              </button>
              <button type="button" class="btn btn-secondary lc-sample-btn" data-lang="${escapeHtml(lang.code)}" data-sample="${escapeHtml(sample)}">
                Use Test Sentence
              </button>
            </div>

            <form class="typed-form lc-form" data-lang="${escapeHtml(lang.code)}">
              <input type="text" class="typed-input lc-input" value="${escapeHtml(rec.transcript || '')}"
                placeholder="Type or speak in ${escapeHtml(lang.label)}..." aria-label="Test input for ${escapeHtml(lang.label)}" />
              <button type="submit" class="btn btn-primary">Parse</button>
            </form>

            ${rec.transcript ? `
              <div class="lc-result">
                <div><strong>Transcript:</strong> ${escapeHtml(rec.transcript)}</div>
                <div><strong>Parsed line:</strong>
                  ${line
                    ? `<code>${escapeHtml(line.itemId || line.rawName)}</code> · qty <code>${escapeHtml(line.qty)}</code> · unit <code>${escapeHtml(line.unit || '—')}</code> · total <code>${escapeHtml(formatINR(line.lineTotalPaise))}</code>`
                    : '<em>No item parsed</em>'}
                  ${rec.warnings?.length ? ` <span class="badge badge-warn">${escapeHtml(rec.warnings.join(', '))}</span>` : ''}
                </div>
              </div>
            ` : ''}

            <div class="sheet-actions">
              <button type="button" class="btn ${rec.verdict === 'right' ? 'btn-confirm' : 'btn-secondary'} lc-right-btn" data-lang="${escapeHtml(lang.code)}">
                ✓ Looks right
              </button>
              <button type="button" class="btn ${rec.verdict === 'wrong' ? 'btn-danger' : 'btn-secondary'} lc-wrong-btn" data-lang="${escapeHtml(lang.code)}">
                ✕ Wrong
              </button>
              ${rec.verdict ? `<span class="badge ${rec.verdict === 'right' ? 'badge-ok' : 'badge-warn'}">${escapeHtml(rec.verdict)}</span>` : ''}
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;

  el.querySelectorAll('.lc-mic-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const code = btn.dataset.lang;
      recognizer.setLang(code);
      const res = await recognizer.listen();
      if (res?.error) {
        const mapped = guard.recordError(res.error, { lang: code, text: res.text });
        toast(mapped.message, 'warn');
        speaker.speak(mapped.message, code, PROMPTS.hi[res.error] || '');
        return;
      }
      guard.reset();
      checks[code] = { ...(checks[code] || {}), source: 'voice' };
      await evaluateSentence(code, res.text || '');
    });
  });

  el.querySelectorAll('.lc-sample-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const code = btn.dataset.lang;
      checks[code] = { ...(checks[code] || {}), source: 'typed-sample' };
      await evaluateSentence(code, btn.dataset.sample || '');
    });
  });

  el.querySelectorAll('.lc-form').forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const code = form.dataset.lang;
      const val = form.querySelector('.lc-input')?.value.trim();
      if (!val) return;
      checks[code] = { ...(checks[code] || {}), source: 'typed' };
      await evaluateSentence(code, val);
    });
  });

  el.querySelectorAll('.lc-right-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.lang;
      checks[code] = { ...(checks[code] || {}), verdict: 'right' };
      saveChecks(checks);
      toast(`${code}: marked Looks right`, 'success');
      render();
    });
  });

  el.querySelectorAll('.lc-wrong-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.lang;
      checks[code] = { ...(checks[code] || {}), verdict: 'wrong' };
      saveChecks(checks);
      toast(`${code}: marked Wrong`, 'warn');
      render();
    });
  });

  el.querySelector('#btn-export-json')?.addEventListener('click', () => {
    exportedJson = JSON.stringify(buildExportPayload(), null, 2);
    toast('Generated JSON for data/language-status.json', 'info');
    render();
  });

  el.querySelector('#btn-download-json')?.addEventListener('click', () => {
    const blob = new Blob([exportedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'language-status.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  el.querySelector('#btn-clear-checks')?.addEventListener('click', () => {
    checks = {};
    exportedJson = '';
    saveChecks(checks);
    render();
  });
}

render();
