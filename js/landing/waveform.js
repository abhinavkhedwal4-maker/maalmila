/**
 * Subtle voice waveform footer animation (disabled automatically under prefers-reduced-motion).
 */
export function initWaveform() {
  const bars = [...document.querySelectorAll('.wave-bar')];
  if (!bars.length) return;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  let tick = 0;
  setInterval(() => {
    tick += 0.35;
    bars.forEach((bar, i) => {
      const h = 14 + Math.round(16 * Math.abs(Math.sin(tick + i * 0.55)));
      bar.style.height = `${h}px`;
    });
  }, 160);
}

initWaveform();
