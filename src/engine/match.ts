import type { Row } from './types';

/** Whether a row can be highlighted and clicked. */
export function usable(row: Row | undefined): row is Row {
  return !!row && !row.separator && !row.disabled;
}

/**
 * Finds a row again after its level was edited, and returns its new position or -1.
 *
 * Pages may replace a row with a new object for the same thing. So if the key is gone, the row that took its
 * position counts as the same one, unless that row was in the level before.
 */
export function findRow(row: Row, position: number, before: readonly Row[], now: readonly Row[]): number {
  if (now[position]?.key === row.key) return position;
  const moved = now.findIndex((candidate) => candidate.key === row.key);
  if (moved !== -1 || row.certain) return moved;

  const successor = now[position];
  return successor && !before.some((old) => old.key === successor.key) ? position : -1;
}
