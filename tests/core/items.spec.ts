import { expect, test } from '@playwright/test';
import { ItemTree, type StoredItem } from '../../src/items';

const tree = () =>
  new ItemTree([
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B', items: [{ id: 'b1' }, { id: 'b2' }] },
    { id: 'c', label: 'C' },
  ]);

/** The ids of a tree, with submenus in brackets. */
const ids = (items: readonly StoredItem[]): string =>
  items.map((item) => (item.id ?? '?') + (item.items ? `(${ids(item.items)})` : '')).join(' ');

test('add puts items at the end', () => {
  const items = tree();
  items.add({ id: 'd' });
  items.add([{ id: 'e' }, { id: 'f' }]);
  expect(ids(items.items)).toBe('a b(b1 b2) c d e f');
});

test('add puts items before another one, also in a submenu', () => {
  const items = tree();
  items.add([{ id: 'x' }, { id: 'y' }], { before: 'b' });
  items.add({ id: 'z' }, { before: 'b2' });
  expect(ids(items.items)).toBe('a x y b(b1 z b2) c');
});

test('add puts items into a submenu, and creates it if needed', () => {
  const items = tree();
  items.add({ id: 'b3' }, { into: 'b' });
  items.add({ id: 'c1' }, { into: 'c' });
  expect(ids(items.items)).toBe('a b(b1 b2 b3) c(c1)');
});

test('add copies what it gets', () => {
  const items = tree();
  const mine = { id: 'd', items: [{ id: 'd1' }] };
  items.add(mine);
  expect(items.items[3]).toEqual(mine);
  expect(items.items[3]).not.toBe(mine);
  expect(items.items[3]!.items![0]).not.toBe(mine.items[0]);
});

test('remove takes an item away, also from a submenu', () => {
  const items = tree();
  items.remove('b1');
  items.remove('a');
  expect(ids(items.items)).toBe('b(b2) c');
});

test('an item itself can be the target', () => {
  const items = tree();
  items.remove(items.items[1]!.items![0]!);
  expect(ids(items.items)).toBe('a b(b2) c');
});

test('update changes an item and keeps the object', () => {
  const items = tree();
  const item = items.items[0]!;
  items.update('a', { id: 'a', label: 'New', disabled: true });
  expect(items.items[0]).toBe(item);
  expect(item).toEqual({ id: 'a', label: 'New', disabled: true });
});

test('update removes a property that is undefined', () => {
  const items = tree();
  items.update('b', { label: undefined, items: undefined });
  expect(Object.keys(items.items[1]!)).toEqual(['id']);
});

test('update replaces data as a whole, and keeps the object it gets', () => {
  const items = new ItemTree([{ id: 'a', data: { userId: 1, role: 'admin' } }]);
  const data = { userId: 2 };
  items.update('a', { data });
  expect(items.items[0]!.data).toBe(data);
});

test('update replaces a submenu with a copy', () => {
  const items = tree();
  const mine = [{ id: 'b2' }, { id: 'new' }];
  items.update('b', { items: mine });
  expect(ids(items.items)).toBe('a b(b2 new) c');
  expect(items.items[1]!.items![0]).not.toBe(mine[0]);
});

test('items without an id can have null there, as in data from a database', () => {
  const items = new ItemTree([{ id: null, label: 'A' }, { id: null, label: 'B' }]);
  expect(items.items).toHaveLength(2);
});

const mistakes: [string, string, (items: ItemTree) => void][] = [
  ['adding an id that exists', 'Duplicate id "b1"', (items) => items.add({ id: 'b1' })],
  ['adding the same id twice', 'Duplicate id "x"', (items) => items.add([{ id: 'x' }, { items: [{ id: 'x' }] }])],
  ['updating to a submenu with an id that exists', 'Duplicate id "a"', (items) => items.update('b', { items: [{ id: 'a' }] })],
  ['updating to a submenu with the own id', 'Duplicate id "b"', (items) => items.update('b', { items: [{ id: 'b' }] })],
  ['removing an unknown id', 'No item with id "x"', (items) => items.remove('x')],
  ['updating an unknown id', 'No item with id "x"', (items) => items.update('x', {})],
  ['adding before an unknown id', 'No item with id "x"', (items) => items.add({}, { before: 'x' })],
  ['adding into an unknown id', 'No item with id "x"', (items) => items.add({}, { into: 'x' })],
  ['removing an object from elsewhere', 'This item is not in the menu', (items) => items.remove({ id: 'a' })],
  ['changing an id', "The id of an item can't be changed", (items) => items.update('a', { id: 'x', label: 'New' })],
  ['removing an id', "The id of an item can't be changed", (items) => items.update('a', { id: undefined })],
];

for (const [name, message, run] of mistakes) {
  test(`${name} throws and changes nothing`, () => {
    const items = tree();
    expect(() => run(items)).toThrow(message);
    expect(items.items).toEqual(tree().items);
  });
}
