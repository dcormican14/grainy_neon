/**
 * IconRail behaviour.
 *
 * - Home variant: clicking a section item dispatches `site:scroll-to` instead of
 *   jumping; core/scroll scrolls, focuses the section and updates the hash.
 *   Without JS the anchors just work.
 * - Listens to `site:section-change` and marks the active item (rust fill +
 *   `aria-current="true"`).
 * - Desktop: hover / keyboard focus runs a short glitch on the sliding label.
 * - Mobile: the toggle opens the panel (a popover: Escape and outside taps close
 *   it natively). We add aria-expanded, focus the first item on open, close on
 *   selection and return focus to the toggle on close. Browsers without the
 *   Popover API get an equivalent fallback driven by `data-open`.
 */
import { glitch } from '../../core/motion/glitch';

const SELECTOR = '[data-module="icon-rail"]';
const MOBILE_QUERY = '(max-width: 767.98px)';

type SectionChangeDetail = { id: string; colorway?: number };

export function initIconRail(root: HTMLElement | null = document.querySelector<HTMLElement>(SELECTOR)): void {
  if (!root || root.dataset.iconRailReady !== undefined) return;
  root.dataset.iconRailReady = '';

  const variant = root.dataset.variant === 'case-study' ? 'case-study' : 'home';
  const toggle = root.querySelector<HTMLButtonElement>('[data-icon-rail-toggle]');
  const panel = root.querySelector<HTMLElement>('[data-icon-rail-panel]');
  const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-icon-rail-link]'));
  const sectionItems = links.filter((link) => link.hasAttribute('data-icon-rail-item'));
  const mobile = window.matchMedia(MOBILE_QUERY);
  const hasPopover = !!panel && typeof panel.showPopover === 'function' && panel.hasAttribute('popover');

  /* ---------------------------------------------------------------- active */

  function setActive(id: string | null): void {
    for (const link of sectionItems) {
      const on = id !== null && link.dataset.target === id;
      link.classList.toggle('icon-rail__item--active', on);
      if (on) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  if (variant === 'home') {
    document.addEventListener('site:section-change', (event) => {
      const detail = (event as CustomEvent<SectionChangeDetail>).detail;
      if (detail && typeof detail.id === 'string') setActive(detail.id);
    });
    // The scroll spy may have reported before this script ran: derive a first
    // value from the layout once (no observer; core/scroll owns scroll spy).
    setActive(currentSection());
  }

  /* ----------------------------------------------------------------- panel */

  let closingForSelection = false;

  const isOpen = (): boolean =>
    !!panel && (hasPopover ? panel.matches(':popover-open') : panel.hasAttribute('data-open'));

  function syncExpanded(open: boolean): void {
    toggle?.setAttribute('aria-expanded', String(open));
  }

  function onOpened(): void {
    syncExpanded(true);
    const first = links[0];
    first?.focus({ preventScroll: true });
  }

  function onClosed(): void {
    syncExpanded(false);
    if (closingForSelection) {
      closingForSelection = false;
      return;
    }
    // Escape, outside tap or the toggle itself: focus goes back to the toggle,
    // unless the outside tap landed on another control. Taps on plain content
    // focus nothing (body) or a programmatic target such as <main tabindex=-1>.
    const active = document.activeElement;
    const nothingChosen =
      !active ||
      active === document.body ||
      (panel !== null && panel.contains(active)) ||
      active.getAttribute('tabindex') === '-1';
    if (mobile.matches && toggle && nothingChosen) {
      toggle.focus({ preventScroll: true });
    }
  }

  function close(forSelection = false): void {
    if (!panel || !isOpen()) return;
    closingForSelection = forSelection;
    if (hasPopover) {
      panel.hidePopover();
    } else {
      panel.removeAttribute('data-open');
      onClosed();
    }
  }

  if (toggle && panel) {
    syncExpanded(false);

    if (hasPopover) {
      panel.addEventListener('toggle', (event) => {
        const state = (event as ToggleEvent).newState;
        if (state === 'open') onOpened();
        else onClosed();
      });
    } else {
      // No Popover API: drive the same states by hand.
      toggle.removeAttribute('popovertarget');
      toggle.addEventListener('click', () => {
        if (isOpen()) {
          close();
        } else {
          panel.setAttribute('data-open', '');
          onOpened();
        }
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && isOpen()) close();
      });
      document.addEventListener('pointerdown', (event) => {
        const target = event.target as Node | null;
        if (isOpen() && target && !panel.contains(target) && !toggle.contains(target)) close();
      });
    }

    // Growing past the breakpoint with the panel open: just close it.
    mobile.addEventListener('change', () => {
      if (!mobile.matches) close(true);
    });
  }

  /* ----------------------------------------------------------- navigation */

  for (const link of links) {
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const id = link.dataset.target;
      const section = variant === 'home' && id ? document.getElementById(id) : null;

      if (!section) {
        close(true);
        // Home variant on a page without that section (e.g. a 404 rendered with
        // the default rail): go to the home page anchor instead of a dead `#id`.
        if (variant === 'home' && id && link.getAttribute('href') === `#${id}`) {
          event.preventDefault();
          window.location.assign(`/#${id}`);
        }
        // Otherwise: real navigation (back arrow, case-study links, external links).
        return;
      }

      event.preventDefault();
      close(true);
      // core/scroll scrolls, then moves focus to the section (its heading) and
      // updates the hash on arrival, like a native in-page link.
      document.dispatchEvent(
        new CustomEvent('site:scroll-to', { detail: { target: id === 'top' ? 'top' : `#${CSS.escape(section.id)}` } }),
      );
    });
  }

  /* ---------------------------------------------------- label glitch accent */

  for (const link of links) {
    const label = link.querySelector<HTMLElement>('[data-icon-rail-label]');
    if (!label) continue;
    const burst = () => {
      if (!mobile.matches) void glitch(label);
    };
    link.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') burst();
    });
    link.addEventListener('focus', () => {
      if (link.matches(':focus-visible')) burst();
    });
  }
}

/** The `[data-section]` whose top edge last crossed 40% of the viewport. */
function currentSection(): string | null {
  const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-section]'));
  if (sections.length === 0) return null;
  const line = window.innerHeight * 0.4;
  let current = sections[0];
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= line) current = section;
  }
  return current.dataset.section || current.id || null;
}
