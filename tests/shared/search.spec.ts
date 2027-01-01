import { expect, fruit, LONG_LABEL, nested, test } from '../menu-page';

const settings = { searchBar: true };

test('only the first menu has a search box, and it gets focus', async ({ menu }) => {
  await menu.start({ settings });
  await expect(menu.input).toBeFocused();
  await menu.row('More').hover();
  expect((await menu.state()).levels).toHaveLength(2);
  await expect(menu.input).toHaveCount(1);
  await expect(menu.input).toBeFocused();
});

test('search looks into submenus and ignores case and surrounding spaces', async ({ menu }) => {
  await menu.start({ settings, options: fruit() });
  await menu.input.fill('  APPLE ');
  expect((await menu.state()).levels).toEqual(['Apple|Apple deep|apple in group|Apple parent|APPLE last']);
});

test('a result opens its own submenu', async ({ menu }) => {
  await menu.start({ settings, options: fruit() });
  await menu.input.fill('apple');
  await menu.row('Apple parent').hover();
  expect((await menu.state()).levels[1]).toBe('apple child');
});

test('a search without results says so', async ({ menu }) => {
  await menu.start({ settings });
  await menu.input.fill('zzz');
  expect((await menu.state()).levels).toEqual(['< Empty >']);
});

test('typing closes an open submenu', async ({ menu }) => {
  await menu.start({ settings });
  await menu.row('More').hover();
  expect((await menu.state()).levels).toHaveLength(2);
  await menu.page.keyboard.type('s');
  expect((await menu.state()).levels).toHaveLength(1);
});

test('clearing the box brings back all rows without a highlight', async ({ menu }) => {
  await menu.start({ settings });
  await menu.page.keyboard.type('a');
  expect((await menu.state()).levels).toEqual(['Add|Last']);
  await menu.page.keyboard.press('Backspace');
  expect(await menu.state()).toEqual({ levels: ['Add|More|-|Off|Last'], active: '', open: '' });
});

test('a wide result moves the menu sideways only', async ({ menu }) => {
  await menu.start({ settings, options: [{ label: 'Find' }, { label: 'More', submenu: [{ label: LONG_LABEL }] }], at: [600, 80] });
  expect((await menu.box(0)).x).toBe(600);
  await menu.page.keyboard.type('very');
  const box = await menu.box(0);
  expect(box.right).toBeCloseTo(600, 1);
  expect(box.y).toBe(80);
});

test('rows without a label do not break searching', async ({ menu }) => {
  await menu.start({ settings, options: [{ label: null }, {}, { label: '' }, { icon: 'fa fa-plus' }, ...nested().slice(0, 1)] });
  await menu.page.keyboard.type('a');
  expect((await menu.state()).levels).toEqual(['Add']);
  await menu.page.waitForTimeout(200);
  expect(menu.errors).toBe(0);
});
