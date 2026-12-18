/**
 * IconRail data: icon artwork and the default item list.
 *
 * Icons are drawn on a 24 x 24 grid with 1.75 px round strokes and no fills,
 * so they read as one family. They inherit `currentColor` and are rendered with
 * `aria-hidden="true"` (every link carries its own `aria-label`).
 */

export const ICONS = {
  home: '<path d="M4.5 10.2 12 4l7.5 6.2V19a1 1 0 0 1-1 1H15v-5.5H9V20H5.5a1 1 0 0 1-1-1z"/>',
  about: '<circle cx="12" cy="8.25" r="3.5"/><path d="M5.25 19.75c.8-3.55 3.4-5.5 6.75-5.5s5.95 1.95 6.75 5.5"/>',
  projects: '<path d="m12 4 8 4.25-8 4.25-8-4.25z"/><path d="m4 12.25 8 4.25 8-4.25"/><path d="m4 16.25 8 4.25 8-4.25"/>',
  experience:
    '<rect x="3.75" y="7.5" width="16.5" height="12" rx="2"/><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5"/><path d="M3.75 12.75h16.5"/>',
  contact: '<rect x="3.75" y="5.5" width="16.5" height="13" rx="2"/><path d="m4.5 7.25 7.5 5.75 7.5-5.75"/>',
  writing: '<path d="M15.25 4.75 19.25 8.75 9 19H5v-4z"/><path d="m12.75 7.25 4 4"/>',
  back: '<path d="M19 12H5.5"/><path d="m11 6-6 6 6 6"/>',
  github:
    '<path d="M9 19.25c-3.4 1-3.9-1.6-5.4-2"/><path d="M15 21v-3.2a3 3 0 0 0-.85-2.3c2.85-.3 5.85-1.4 5.85-6.3a4.9 4.9 0 0 0-1.3-3.4 4.6 4.6 0 0 0-.1-3.4s-1.1-.35-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.05 5.4 2.4 5.4 2.4a4.6 4.6 0 0 0-.1 3.4A4.9 4.9 0 0 0 4 9.2c0 4.9 3 6 5.85 6.3A3 3 0 0 0 9 17.8V21"/>',
  linkedin:
    '<rect x="3.75" y="3.75" width="16.5" height="16.5" rx="3"/><path d="M8.25 10.5v5.75"/><path d="M8.25 7.6v.01"/><path d="M12 16.25V10.5"/><path d="M12 13.25a2.6 2.6 0 0 1 5.2 0v3"/>',
  menu: '<path d="M5 7.5h14"/><path d="M5 12h14"/><path d="M5 16.5h8"/>',
  close: '<path d="m6.5 6.5 11 11"/><path d="m17.5 6.5-11 11"/>',
  external: '<path d="M8 16 16 8"/><path d="M9.5 8H16v6.5"/>',
} as const;

export type IconName = keyof typeof ICONS;

export interface RailItem {
  /** Section id on the home page (`top`, `about`, ...). Used for scroll spy and links. */
  id: string;
  /** Visible label and accessible name. */
  label: string;
  /** Icon from ICONS. Defaults to the id when it names an icon, else `home`. */
  icon?: IconName;
  /** Explicit href; overrides the `#id` / `/#id` link built from `id`. */
  href?: string;
}

/**
 * Default home-page items. To add Writing once posts exist, add
 * `{ id: 'writing', label: 'Writing', icon: 'writing' }` after Experience
 * (or pass the full list to DocumentLayout's `railItems`).
 */
export const DEFAULT_ITEMS: readonly RailItem[] = [
  { id: 'top', label: 'Home', icon: 'home' },
  { id: 'about', label: 'About', icon: 'about' },
  { id: 'projects', label: 'Projects', icon: 'projects' },
  { id: 'experience', label: 'Experience', icon: 'experience' },
  { id: 'contact', label: 'Contact', icon: 'contact' },
];

export function iconFor(item: RailItem): string {
  if (item.icon) return ICONS[item.icon];
  return item.id in ICONS ? ICONS[item.id as IconName] : ICONS.home;
}
