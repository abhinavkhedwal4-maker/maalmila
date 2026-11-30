import { LOCALES } from '../nlp/lexicon-loader.js';

/**
 * Return true if browser speechSynthesis exposes a matching voice for `lang`.
 * @param {string} [lang='hi']
 * @returns {boolean}
 */
export function hasVoiceFor(lang = 'hi') {
  const synth = globalThis.speechSynthesis;
  if (!synth) return false;
  try {
    const voices = synth.getVoices?.() || [];
    const eff = lang === 'auto' ? 'hi' : lang;
    const locale = (LOCALES[eff] || 'hi-IN').toLowerCase();
    return voices.some(v => {
      const vl = (v.lang || '').toLowerCase();
      return vl === locale || vl.startsWith(eff.toLowerCase());
    });
  } catch {
    return false;
  }
}

/**
 * Speak `text` in the specified language using Web Speech `speechSynthesis`.
 * If `lang` has no installed browser voice and `fallbackText` is provided, falls back to
 * Hinglish (`hi-IN` or default voice) cleanly. Always cancels any previous utterance and
 * resolves silently if TTS is unavailable.
 * @param {string} text
 * @param {string} [lang='hi']
 * @param {string} [fallbackText]
 * @returns {Promise<{ usedFallback: boolean }>}
 */
export function speak(text, lang = 'hi', fallbackText = '') {
  const synth = globalThis.speechSynthesis;
  const Utterance = globalThis.SpeechSynthesisUtterance;
  if (!synth || !Utterance || !text) return Promise.resolve({ usedFallback: false });

  try {
    synth.cancel();
  } catch {
    return Promise.resolve({ usedFallback: false });
  }

  return new Promise(resolve => {
    let settled = false;
    const effLang = lang === 'auto' ? 'hi' : lang;
    const voices = (() => { try { return synth.getVoices?.() || []; } catch { return []; } })();
    const findVoice = code => {
      const loc = (LOCALES[code] || 'hi-IN').toLowerCase();
      return voices.find(v => v.lang?.toLowerCase() === loc)
        || voices.find(v => v.lang?.toLowerCase().startsWith(code.toLowerCase()));
    };

    let picked = findVoice(effLang);
    let spokenText = String(text);
    let spokenLang = LOCALES[effLang] || 'hi-IN';
    let usedFallback = false;

    if (!picked && effLang !== 'hi' && effLang !== 'en') {
      picked = findVoice('hi') || findVoice('en') || null;
      if (fallbackText) spokenText = String(fallbackText);
      spokenLang = picked?.lang || 'hi-IN';
      usedFallback = true;
    }

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ usedFallback });
    };

    const utt = new Utterance(spokenText);
    utt.lang = spokenLang;
    utt.rate = 0.98;
    if (picked) utt.voice = picked;

    utt.onend = done;
    utt.onerror = done;
    const timer = setTimeout(done, Math.max(2500, Math.min(12000, spokenText.length * 90)));

    try {
      synth.speak(utt);
    } catch {
      done();
    }
  });
}

/**
 * Cancel any active speech synthesis utterance.
 */
export function stopSpeaking() {
  try { globalThis.speechSynthesis?.cancel(); } catch {}
}
