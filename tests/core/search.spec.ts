import { expect, fruit, nested, test, type MenuPage, type Option } from '../menu-page';

const settings = { searchBar: true };
const active = async (menu: MenuPage) => (await menu.state()).active;
const levelCount = async (menu: MenuPage) => (await menu.state()).levels.length;
const greek = (): Option[] => [
  { label: 'Alpha', submenu: [{ label: 'one' }] },
  { label: 'Beta', submenu: [{ label: 'two' }] },
];

/** Moves the mouse to the middle of a row, and returns a function that moves it 3 pixels further. */
async function restOn(menu: MenuPage, label: string): Promise<() => Promise<void>> {
  const row = (await menu.row(label).boundingBox())!;
  const [x, y] = [row.x + row.width / 2, row.y + row.height / 2];
  await menu.page.mouse.move(x, y);
  return () => menu.page.mouse.move(x + 3, y);
}

test('the search box has a placeholder', async ({ menu }) => {
  await menu.start({ settings });
  await expect(menu.input).toHaveAttribute('placeholder', 'Search...');
  await menu.start({ settings: { ...settings, searchBarPlaceholder: 'Find' } });
  await expect(menu.input).toHaveAttribute('placeholder', 'Find');
});

test('separators are never found', async ({ menu }) => {
  await menu.start({ settings, options: [{ separator: true, label: 'Apple' }, { label: 'Pear' }] });
  await menu.page.keyboard.type('apple');
  expect((await menu.state()).levels).toEqual(['< Empty >']);
});

test('search looks at the visible text of an HTML label', async ({ menu }) => {
  await menu.start({ settings, options: [{ label: 'Tom &amp; <b>Jerry</b>', html: true }, { label: 'Pear' }] });
  await menu.input.fill('tom & j');
  expect((await menu.state()).levels).toEqual(['Tom & Jerry']);
  await menu.input.fill('amp');
  expect((await menu.state()).levels).toEqual(['< Empty >']);
});

test('searching does not run scripts in an HTML label', async ({ menu }) => {
  const label = '<img src=x onerror="window.ran=1"> pic';
  await menu.start({ settings, options: [{ label: 'More', submenu: [{ label, html: true }] }] });
  await menu.page.keyboard.type('zzz');
  expect((await menu.state()).levels).toEqual(['< Empty >']);
  await menu.page.waitForTimeout(300);
  expect(await menu.page.evaluate(() => 'ran' in window)).toBe(false);
});

test('Enter that confirms a composed word does not run an item', async ({ menu }) => {
  await menu.start({ settings });
  await menu.page.keyboard.type('add');
  await menu.input.evaluate((input) =>
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })),
  );
  expect(await menu.log()).toEqual([]);
  await menu.page.keyboard.press('Enter');
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['Add']);
});

test('the first usable result is highlighted', async ({ menu }) => {
  await menu.start({ settings, options: fruit() });
  await menu.page.keyboard.type('apple');
  expect(await active(menu)).toBe('Apple deep');
});

test('a resting mouse does not take the highlight from the first result', async ({ menu }) => {
  await menu.start({ settings, options: [...nested(), { label: 'Banana' }] });
  await restOn(menu, 'More');
  await menu.page.keyboard.type('a');
  expect((await menu.state()).levels).toEqual(['Add|Last|Banana']);
  await menu.page.waitForTimeout(500);
  expect(await active(menu)).toBe('Add');
});

test('another result under the mouse opens its submenu when the mouse moves', async ({ menu }) => {
  await menu.start({ settings, options: greek() });
  const moveOn = await restOn(menu, 'Alpha');
  await menu.page.keyboard.type('b');
  await menu.page.waitForTimeout(300);
  expect(await levelCount(menu)).toBe(1);
  await moveOn();
  expect((await menu.state()).levels).toEqual(['Beta', 'two']);
});

test('the same result under the mouse does not open its submenu again', async ({ menu }) => {
  await menu.start({ settings, options: greek() });
  const moveOn = await restOn(menu, 'Alpha');
  expect(await levelCount(menu)).toBe(2);
  await menu.page.keyboard.type('a');
  expect(await levelCount(menu)).toBe(1);
  await moveOn();
  await menu.page.waitForTimeout(300);
  expect(await levelCount(menu)).toBe(1);
});
