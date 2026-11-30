/**
 * Accordion enhancement for native <details> FAQ items (works without JS as well).
 */
export function initFaq() {
  const items = [...document.querySelectorAll('.faq-item')];
  items.forEach(det => {
    det.addEventListener('toggle', () => {
      if (!det.open) return;
      items.forEach(other => {
        if (other !== det && other.open) other.open = false;
      });
    });
  });
}

initFaq();
