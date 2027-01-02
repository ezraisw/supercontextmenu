/** What browsers show on top of the page. Menus in `body` are behind it, and can't be used if it is a modal dialog. */
const TOP_LAYER = ':modal, :popover-open, :fullscreen';

/** The element that contains this one, also if that is outside of a shadow root. */
function above(element: Element): Element | null {
  const root = element.getRootNode();
  return element.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
}

/**
 * Finds out where a menu has to go to be usable. `null` means `body`, as usual.
 *
 * `wanted` is what the page asked for, and `target` is where the menu was opened.
 */
export function findContainer(wanted: Element | null | undefined, target: EventTarget | null | undefined): Element | null {
  // Browsers without popovers can't show a menu on top of a dialog, and don't know all of the selectors.
  if (!('showPopover' in HTMLElement.prototype)) return null;
  // The target can be missing, or gone by now if it was a row of a menu that closed.
  const start = target instanceof Element && target.isConnected ? target : document.activeElement;
  const container = wanted ?? coverAround(start);
  // The whole page can be shown fullscreen too.
  return container?.isConnected && !container.contains(document.body) ? container : null;
}

/** The nearest element around this one that is shown on top of the page. Menus don't count. */
function coverAround(start: Element | null): Element | null {
  for (let element = start; element; element = above(element)) {
    if (element.matches(TOP_LAYER) && !element.matches('.scm-menu')) return element;
  }
  return null;
}
