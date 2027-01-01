import { expect, test } from '@playwright/test';
import { findRow, usable } from '../../src/engine/match';
import type { Row } from '../../src/engine/types';

const row = (key: string, more: Partial<Row> = {}): Row => ({
  key,
  certain: false,
  source: null,
  separator: false,
  disabled: false,
  submenu: false,
  label: key,
  html: false,
  icon: '',
  text: key,
  ...more,
});
const level = (keys: string) => keys.split(' ').map((key) => row(key));

/** Looks for the row at `position` of `before` after the level became `now`. */
const find = (before: string, position: number, now: string) => {
  const rows = level(before);
  return findRow(rows[position]!, position, rows, level(now));
};

test('a row that moved is found by its key', () => {
  expect(find('A B C', 1, 'X A B C')).toBe(2);
});

test('a replaced row is found by its position', () => {
  expect(find('A B C', 1, 'A X C')).toBe(1);
  expect(find('A B C', 1, 'X Y Z')).toBe(1);
});

test('a row that is certain to be gone is not looked up by position', () => {
  const before = [row('A'), row('B', { certain: true }), row('C')];
  expect(findRow(before[1]!, 1, before, level('A X C'))).toBe(-1);
});

test('a row that was in the level before does not count as a replacement', () => {
  expect(find('A B C', 1, 'A C')).toBe(-1);
});

test('a row is gone if nothing is at its position', () => {
  expect(find('A B C', 1, 'A')).toBe(-1);
});

test('of two rows with the same key, the one at the same position comes first', () => {
  expect(find('B A B', 2, 'B A B')).toBe(2);
  expect(find('B A B', 2, 'A B')).toBe(1);
});

test('separators and disabled rows are not usable', () => {
  expect(usable(row('A'))).toBe(true);
  expect(usable(row('A', { disabled: true }))).toBe(false);
  expect(usable(row('A', { separator: true }))).toBe(false);
  expect(usable(undefined)).toBe(false);
});
