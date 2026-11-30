const memListeners = new Map();

/**
 * Emit a voice event (`voice:final`, `voice:error`, `voice:interim`) on `globalThis`
 * and internal listeners.
 * @param {string} name
 * @param {object} [detail={}]
 */
export function emitVoice(name, detail = {}) {
  if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
    globalThis.dispatchEvent(new CustomEvent(name, { detail }));
  }
  const set = memListeners.get(name);
  if (set) {
    for (const fn of set) fn({ detail, type: name });
  }
}

/**
 * Subscribe to a voice event (`voice:final`, `voice:error`, `voice:interim`).
 * Returns an unsubscribe function.
 * @param {string} name
 * @param {(event: CustomEvent | { detail: object, type: string }) => void} handler
 * @returns {() => void}
 */
export function onVoice(name, handler) {
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener(name, handler);
    return () => globalThis.removeEventListener?.(name, handler);
  }
  if (!memListeners.has(name)) memListeners.set(name, new Set());
  memListeners.get(name).add(handler);
  return () => memListeners.get(name)?.delete(handler);
}
