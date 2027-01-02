import type { Engine } from './engine';
import type { Host } from './types';

/** In which directions a level may move. */
export interface Moves {
  x: boolean;
  y: boolean;
}

/**
 * The width or height of an element with padding and border.
 *
 * It is read from the computed style, as jQuery does it. `getBoundingClientRect()` differs in the last digits,
 * which is enough to draw some letters differently than the jQuery version did.
 */
function outerSize(element: Element, name: 'width' | 'height'): number {
  const style = getComputedStyle(element);
  const size = parseFloat(style[name]) || 0;
  if (style.boxSizing === 'border-box') return size;
  const around =
    name === 'width'
      ? [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth]
      : [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth];
  return around.reduce((sum, value) => sum + (parseFloat(value) || 0), size);
}

/**
 * Where `left: 0` and `top: 0` are, seen from the corner of the page. It isn't the corner itself if the body is
 * positioned. A plain element measures it, because the menu can have a margin or an animation from the page's CSS.
 */
function findOrigin(): { x: number; y: number } {
  const probe = document.createElement('div');
  probe.style.cssText = 'all:initial!important;position:absolute!important;left:0!important;top:0!important';
  document.body.append(probe);
  const { left, top } = probe.getBoundingClientRect();
  probe.remove();
  return { x: left + window.scrollX, y: top + window.scrollY };
}

/** Sizes a level and puts it where it belongs. The steps depend on each other, so their order matters. */
export function place(engine: Engine, host: Host, index: number, moves: Moves): void {
  const level = engine.levels[index]!;
  const { element, list } = level;
  const { style } = element;
  // The visible part of the page, without scrollbars. On pages without a doctype, the body knows its size.
  const { clientWidth, clientHeight } = document.scrollingElement ?? document.documentElement;
  const view = { left: window.scrollX, top: window.scrollY, width: clientWidth, height: clientHeight };
  const scrollTop = list.scrollTop;

  // The sizes come first, because the position depends on them.
  const size = host.size(index);
  style.minWidth = size.minWidth ?? '';
  style.zIndex = size.zIndex ?? '';
  style.maxHeight = size.maxHeight ?? '';
  const limit = getComputedStyle(element).maxHeight;

  // At the right edge of the page, the menu could not take the width it needs.
  style.left = '0px';
  style.top = '0px';
  // In the top layer of the browser, nothing on the page moves the corner.
  const origin = engine.container ? { x: 0, y: 0 } : findOrigin();
  const width = outerSize(element, 'width');
  const height = outerSize(element, 'height');

  const fitsX = (x: number) => x - view.left + width < view.width;
  const fitsY = (y: number) => y - view.top + height < view.height;
  let start = engine.start;
  const flip = { x: width, y: height };
  if (index > 0) {
    // A submenu starts beside its row. It flips over its parent, and lines up its last row instead of its first.
    const parent = engine.levels[index - 1]!;
    const row = parent.list.children[parent.openPosition] as HTMLElement;
    const parentWidth = outerSize(parent.element, 'width');
    start = {
      x: parent.x + parentWidth,
      y: parent.y + row.offsetTop - parent.list.scrollTop - parseInt(getComputedStyle(parent.list).paddingTop),
    };
    const { paddingTop, paddingBottom } = getComputedStyle(list);
    flip.x += parentWidth;
    flip.y -= parseInt(paddingTop) + parseInt(paddingBottom) + outerSize(list.lastElementChild!, 'height');
  }

  // A first menu that was placed before stays where it is, as long as it fits there.
  const stays = index === 0 && level.placed;
  if ((moves.x || !level.placed) && !(stays && fitsX(level.x))) {
    level.x = fitsX(start.x) ? start.x : Math.max(start.x - flip.x, view.left);
  }
  if ((moves.y || !level.placed) && !(stays && fitsY(level.y))) {
    level.y = fitsY(start.y) ? start.y : Math.max(start.y - flip.y, view.top);
  }
  level.placed = true;
  style.left = `${level.x - origin.x}px`;
  style.top = `${level.y - origin.y}px`;

  // The limit stays as the browser gave it, because it can be a percentage.
  const room = `${view.height - (level.y - view.top)}px`;
  style.maxHeight = limit === 'none' ? room : `min(${limit}, ${room})`;

  // Measuring without the limit can have moved the list to its top. If it can't go back there, because it became
  // shorter, the engine has to know the new position. If it can, a scroll by the user may still be unnoticed.
  list.scrollTop = scrollTop;
  if (list.scrollTop !== scrollTop) level.scrollTop = list.scrollTop;
}
