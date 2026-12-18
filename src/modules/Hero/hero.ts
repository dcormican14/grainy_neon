/**
 * Hero behaviour: one glitch burst on the name once the loader has exited.
 * glitch() itself does nothing on static/lite tiers or under reduced motion.
 */
import { glitch } from '../../core/motion/glitch';

function init(): void {
  const root = document.querySelector<HTMLElement>('[data-module="hero"]');
  const name = root?.querySelector<HTMLElement>('[data-hero-name]');
  if (!name) return;

  const run = (): void => {
    void glitch(name, { duration: 240 });
  };

  // site:ready may already have fired (repeat visit, or the loader was skipped).
  if (document.documentElement.hasAttribute('data-ready')) {
    run();
  } else {
    document.addEventListener('site:ready', run, { once: true });
  }
}

init();
