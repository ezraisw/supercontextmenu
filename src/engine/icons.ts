import { afterChange, attempt } from './change';
import type { Host } from './types';

/** An icon that the host draws itself. */
export interface CustomIcon {
  readonly element: HTMLElement;
  /** What it has to show. */
  icon: unknown;
  /** What the host drew last, or `null` if it drew nothing yet. */
  drawn: { icon: unknown } | null;
  /** What the host wants to run before it draws again, and when the row is gone. */
  cleanup: (() => void) | null;
  /** Whether its row is gone. */
  gone: boolean;
}

/** Finds the element for an icon. The host draws it as soon as the menu is complete, unless it is there already. */
export function prepareIcon(before: CustomIcon | undefined, icon: unknown, host: Host): CustomIcon {
  if (before && before.icon === icon) return before;
  // With a cleanup, the host looks after the content itself, so it gets the same element again.
  const custom = before?.cleanup ? before : createIcon(host);
  if (custom !== before) dropIcon(before);
  custom.icon = icon;
  afterChange(() => drawIcon(custom, host));
  return custom;
}

/** To be called when the row of an icon is gone. */
export function dropIcon(custom: CustomIcon | undefined): void {
  if (!custom) return;
  custom.gone = true;
  afterChange(() => cleanUp(custom));
}

function createIcon({ classes }: Host): CustomIcon {
  const element = document.createElement('i');
  element.className = `${classes.icon} scm-custom`;
  element.setAttribute('aria-hidden', 'true');
  return { element, icon: undefined, drawn: null, cleanup: null, gone: false };
}

function drawIcon(custom: CustomIcon, host: Host): void {
  const { icon } = custom;
  // It can have waited twice.
  if (custom.drawn && custom.drawn.icon === icon) return;
  custom.drawn = { icon };
  cleanUp(custom);
  // By now, its row can be gone or use another element, also because the cleanup changed the menu.
  if (custom.gone) return;
  const cleanup = attempt(() => host.drawIcon!(custom.element, icon));
  if (typeof cleanup !== 'function') return;
  custom.cleanup = cleanup as () => void;
  // The host can also have changed the menu while it was drawing.
  if (custom.gone) cleanUp(custom);
}

function cleanUp(custom: CustomIcon): void {
  const { cleanup } = custom;
  custom.cleanup = null;
  if (cleanup) attempt(cleanup);
}
