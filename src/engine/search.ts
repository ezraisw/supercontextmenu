import type { Row } from './types';

/** What a label looks like on the screen. Parsing HTML this way doesn't run its scripts. */
export function visibleText(label: string, html: boolean): string {
  return html ? (new DOMParser().parseFromString(label, 'text/html').body.textContent ?? '') : label;
}

/**
 * Finds the rows whose text contains the keyword, which has to be in lower case. If a row isn't found itself,
 * the results of its submenu take its place.
 */
export function searchRows(rows: readonly Row[], keyword: string, submenu: (row: Row) => Row[]): Row[] {
  return rows.flatMap((row) => (row.text.toLowerCase().includes(keyword) ? [row] : searchRows(submenu(row), keyword, submenu)));
}
