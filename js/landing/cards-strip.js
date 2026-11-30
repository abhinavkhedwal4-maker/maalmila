/**
 * Expanding 5-card strip (Order, Delivery, Claim, Bill, Languages).
 * Works cleanly via CSS/HTML even without JS; JS adds click/keyboard focus expansion.
 */
export function initCardsStrip() {
  const strip = document.querySelector('.cards-strip');
  if (!strip) return;
  const cards = [...strip.querySelectorAll('.strip-card')];
  if (!cards.length) return;

  function activate(target) {
    cards.forEach(c => {
      const active = c === target;
      c.classList.toggle('is-active', active);
      c.setAttribute('aria-expanded', String(active));
    });
  }

  cards.forEach(card => {
    card.addEventListener('click', () => activate(card));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate(card);
      }
    });
  });
}

initCardsStrip();
