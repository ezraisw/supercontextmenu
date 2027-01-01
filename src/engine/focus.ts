import type { Level } from './engine';

/** The element of a level that takes the focus. */
const focusElement = (level: Level) => level.input ?? level.list;

/** Moves the focus into a level. The page must not scroll, because that would close the menu. */
export function focusLevel(level: Level): void {
  focusElement(level).focus({ preventScroll: true });
}

/** Which level has the focus, or -1 if it is somewhere else on the page. */
export function levelWithFocus(levels: readonly Level[]): number {
  return levels.findIndex(({ element }) => element.contains(document.activeElement));
}

/** Prepares the elements of a level for the keyboard and for screen readers. `id` has to be unique on the page. */
export function makeFocusable({ input, list }: Level, id: string): void {
  list.id = id;
  list.tabIndex = -1;
  input?.setAttribute('aria-controls', id);
}

/** Tells screen readers which row is highlighted, because the focus itself stays on the level. */
export function nameHighlighted(level: Level, position: number): void {
  const row = level.list.children[position];
  if (row) {
    row.id = `${level.list.id}-${position}`;
    focusElement(level).setAttribute('aria-activedescendant', row.id);
  } else {
    focusElement(level).removeAttribute('aria-activedescendant');
  }
}
