/**
 * ProjectCaseStudy behaviour: one glitch burst on the "Next project" title on hover or focus.
 */
import { glitch } from '../../core/motion/glitch';

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-module="project-case-study"]');
  if (!root) return;

  const next = root.querySelector<HTMLElement>('[data-next-title]');
  if (next) {
    const burst = (): void => {
      void glitch(next, { duration: 200 });
    };
    next.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') burst();
    });
    next.addEventListener('focus', burst);
  }
}

init();
