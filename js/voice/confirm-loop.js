import { tokenize } from '../nlp/normalize.js';

/**
 * Classify a spoken confirmation reply against lex.verbs.yes and lex.verbs.no.
 * Checks negative words first so negated affirmations ("nahi theek") do not pass as yes.
 * @param {string} transcript
 * @param {object} lex
 * @returns {'yes' | 'no' | 'unclear'}
 */
export function classifyYesNo(transcript, lex) {
  const tokens = tokenize(transcript);
  if (!tokens.length) return 'unclear';
  const noSet = new Set(lex?.verbs?.no || ['no', 'nahi', 'nahin', 'cancel']);
  const yesSet = new Set(lex?.verbs?.yes || ['yes', 'haan', 'ha', 'ok', 'okay']);
  for (const w of tokens) {
    if (noSet.has(w)) return 'no';
  }
  for (const w of tokens) {
    if (yesSet.has(w)) return 'yes';
  }
  return 'unclear';
}

/**
 * Read back `text` via speaker, then listen once for yes/no via recognizer.
 * If `yesBtn` / `noBtn` elements are provided, tapping either button resolves immediately
 * and stops listening.
 * @param {{ text: string, lex: object, speaker?: { speak: Function }, recognizer?: { listen: Function, stop?: Function }, lang?: string, yesBtn?: HTMLElement, noBtn?: HTMLElement }} opts
 * @returns {Promise<'yes' | 'no' | 'unclear'>}
 */
export function confirm({ text, lex, speaker, recognizer, lang = 'hi', yesBtn = null, noBtn = null }) {
  return new Promise(async resolve => {
    let settled = false;
    const cleanups = [];
    const finish = val => {
      if (settled) return;
      settled = true;
      cleanups.forEach(fn => fn());
      try { recognizer?.stop?.(); } catch {}
      resolve(val);
    };

    if (yesBtn) {
      const onYes = () => finish('yes');
      yesBtn.addEventListener('click', onYes);
      cleanups.push(() => yesBtn.removeEventListener('click', onYes));
    }
    if (noBtn) {
      const onNo = () => finish('no');
      noBtn.addEventListener('click', onNo);
      cleanups.push(() => noBtn.removeEventListener('click', onNo));
    }

    if (speaker?.speak && text) {
      await speaker.speak(text, lang);
      if (settled) return;
    }

    if (!recognizer?.listen) {
      if (!yesBtn && !noBtn) finish('unclear');
      return;
    }

    const res = await recognizer.listen();
    if (settled) return;
    if (res?.error) {
      // If buttons are present, let user tap Confirm/Cancel; otherwise return unclear
      if (!yesBtn && !noBtn) finish('unclear');
      return;
    }
    const decision = classifyYesNo(res?.text || '', lex);
    if (decision === 'unclear' && (yesBtn || noBtn)) {
      // Wait for explicit button press or caller cancellation
      return;
    }
    finish(decision);
  });
}
