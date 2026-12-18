/**
 * Scroll-driven rotation for [data-wireframe] covers.
 *
 * A shape's yaw follows its position in the viewport, so it turns as you
 * scroll past and holds still when you stop: the same rule as the background
 * (nothing moves on its own). Only visible shapes are redrawn, at most once
 * per animation frame. Full and lite tiers only; the static tier and reduced
 * motion keep the build-time still frame.
 */
import { SHAPES, render, type Shape } from './geometry';

/** Radians of rotation per viewport height scrolled. */
const SPIN = 1.3;

let started = false;

export function initWireframes(): void {
  if (started || typeof window === 'undefined') return;
  const tier = document.documentElement.dataset.tier;
  if (tier !== 'full' && tier !== 'lite') return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (typeof IntersectionObserver === 'undefined') return;

  const svgs = [...document.querySelectorAll<SVGSVGElement>('svg[data-wireframe]')].filter((svg) =>
    (SHAPES as readonly string[]).includes(svg.dataset.shape ?? ''),
  );
  if (svgs.length === 0) return;
  started = true;

  const visible = new Set<SVGSVGElement>();
  const lastYaw = new WeakMap<SVGSVGElement, number>();
  let raf = 0;

  const update = (): void => {
    raf = 0;
    const vh = window.innerHeight || 1;
    for (const svg of visible) {
      const rect = svg.getBoundingClientRect();
      const offset = (rect.top + rect.height / 2 - vh / 2) / vh;
      const yaw = offset * SPIN;
      const prev = lastYaw.get(svg);
      if (prev !== undefined && Math.abs(prev - yaw) < 0.001) continue;
      lastYaw.set(svg, yaw);
      const frame = render(svg.dataset.shape as Shape, yaw);
      const paths = svg.querySelectorAll('path');
      const order = [frame.back, frame.accentBack, frame.mid, frame.front, frame.accentFront];
      paths.forEach((path, i) => path.setAttribute('d', order[i] ?? ''));
    }
  };

  const schedule = (): void => {
    if (!raf) raf = requestAnimationFrame(update);
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const svg = entry.target as SVGSVGElement;
        if (entry.isIntersecting) visible.add(svg);
        else visible.delete(svg);
      }
      schedule();
    },
    { rootMargin: '15% 0px' },
  );
  for (const svg of svgs) io.observe(svg);

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
}
