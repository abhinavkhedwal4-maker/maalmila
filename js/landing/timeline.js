/**
 * Interactive 3-step timeline highlight on the landing page.
 */
export function initTimeline() {
  const steps = [...document.querySelectorAll('.timeline-step')];
  if (!steps.length) return;

  steps.forEach(step => {
    step.addEventListener('click', () => {
      steps.forEach(s => s.classList.toggle('is-active', s === step));
    });
  });
}

initTimeline();
