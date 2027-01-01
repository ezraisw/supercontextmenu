import type { Engine, Level, RowPlace } from './engine';
import { usable } from './match';

/** What the engine tells the mouse handling, and asks it. */
export interface Mouse {
  /** To be called whenever another row can have come under the mouse without the mouse moving. */
  contentMoved(): void;
  rowUnderMouse(): RowPlace | null;
  /** To be called when a level was drawn again. `find` returns the new position of a row, or -1. */
  rowsChanged(level: number, find: (position: number) => number): void;
  /** To be called for every scroll event of a list. */
  listScrolled(level: Level): void;
}

const same = (a: RowPlace | null, b: RowPlace | null) => a?.level === b?.level && a?.position === b?.position;

/**
 * Follows the mouse while a menu is open.
 *
 * Browsers also send mouse events when the page changes under a resting mouse. Their coordinates are the same
 * as before, and that is how they are told apart from real movements.
 */
export function listenToMouse(engine: Engine, signal: AbortSignal): Mouse {
  // Menus mostly open at the mouse, so that is where it is assumed to be until it moves.
  let pointer: { x: number; y: number } | null = { x: engine.start.x - scrollX, y: engine.start.y - scrollY };
  let hasMoved = false;
  /** The row that the mouse entered. It is null if another row came there without the mouse moving. */
  let entered: RowPlace | null = null;

  const isAtPointer = (event: MouseEvent) => event.clientX === pointer?.x && event.clientY === pointer.y;
  const underMouse = () => (pointer ? document.elementFromPoint(pointer.x, pointer.y) : null);
  const rowUnderMouse = () => engine.locate(underMouse());

  function contentMoved(): void {
    if (entered && !same(entered, rowUnderMouse())) entered = null;
  }

  function rowsChanged(level: number, find: (position: number) => number): void {
    if (entered?.level !== level) return;
    const position = find(entered.position);
    entered = position === -1 ? null : { level, position };
  }

  function moveTo(event: MouseEvent): void {
    pointer = { x: event.clientX, y: event.clientY };
    hasMoved = true;
    pointAt(engine.locate(event.target));
  }

  function pointAt(place: RowPlace | null): void {
    if (place && same(place, entered)) return;

    const { active } = engine;
    if (active && active.position !== -1 && (active.by === 'mouse' || same(active, entered))) engine.clearHighlight();
    entered = place;
    if (!place) return;

    const row = engine.levels[place.level]!.rows[place.position];
    if (!usable(row)) return;
    engine.highlight(place.level, place.position, 'mouse');
    if (row.submenu) engine.openSubmenu(place.level, place.position);
    else engine.closeFrom(place.level + 1);
  }

  function listScrolled(level: Level): void {
    const index = engine.levels.indexOf(level);
    // The engine scrolls lists too, and then it already knows the new position.
    if (index === -1 || level.list.scrollTop === level.scrollTop) return;
    level.scrollTop = level.list.scrollTop;
    engine.closeFrom(index + 1);

    const target = underMouse();
    if (target && level.list.contains(target)) {
      const place = engine.locate(target);
      if (place && usable(level.rows[place.position])) engine.highlight(place.level, place.position, 'mouse');
      else engine.clearHighlight();
    }
    contentMoved();
  }

  const options = { capture: true, signal };
  document.addEventListener(
    'mousemove',
    (event) => {
      if (!isAtPointer(event)) moveTo(event);
    },
    options,
  );
  // Moving onto an iframe ends the mousemove events, but still sends a mouseover.
  document.addEventListener(
    'mouseover',
    (event) => {
      if (hasMoved && !isAtPointer(event)) moveTo(event);
    },
    options,
  );
  // The wheel also tells where the mouse is, if it hasn't moved since the menu opened somewhere else.
  document.addEventListener(
    'wheel',
    (event) => {
      pointer = { x: event.clientX, y: event.clientY };
      hasMoved = true;
    },
    { ...options, passive: true },
  );
  document.documentElement.addEventListener(
    'mouseleave',
    () => {
      pointer = null;
      pointAt(null);
    },
    { signal },
  );

  return { contentMoved, rowUnderMouse, rowsChanged, listScrolled };
}
