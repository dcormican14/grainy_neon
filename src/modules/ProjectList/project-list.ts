/**
 * ProjectList behaviour: on hover or focus, one glitch burst on the project
 * title. glitch() is a no-op on static/lite tiers and under reduced motion,
 * and rate-limits itself.
 */
import { glitch } from '../../core/motion/glitch';

function init(): void {
  document.querySelectorAll<HTMLElement>('[data-module="project-list"]').forEach((root) => {
    root.querySelectorAll<HTMLElement>('[data-project-item]').forEach((item) => {
      const title = item.querySelector<HTMLElement>('[data-project-title]');
      if (!title) return;
      const burst = (): void => {
        void glitch(title, { duration: 200 });
      };
      item.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') burst();
      });
      title.addEventListener('focus', burst);
    });
  });
}

init();
