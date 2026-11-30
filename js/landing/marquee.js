import { escapeHtml } from '../domain/invoice-render.js';

/**
 * Hydrate language marquee pills from `data/language-status.json` and duplicate track
 * for seamless CSS scroll (respecting prefers-reduced-motion in CSS).
 */
export async function initMarquee() {
  const track = document.querySelector('.marquee-track');
  if (!track) return;

  try {
    const res = await fetch('/data/language-status.json');
    if (res.ok) {
      const list = await res.json();
      track.innerHTML = list.map(m => `
        <span class="marquee-pill ${m.status === 'verified' ? 'is-verified' : ''}">
          ${escapeHtml(m.nativeLabel)} <small>${m.status === 'verified' ? '✓ verified' : `⚠ ${escapeHtml(m.status)}`}</small>
        </span>
      `).join('');
    }
  } catch {}

  if (!track.dataset.cloned) {
    track.dataset.cloned = '1';
    const clone = track.innerHTML;
    track.insertAdjacentHTML('beforeend', clone);
  }
}

initMarquee();
