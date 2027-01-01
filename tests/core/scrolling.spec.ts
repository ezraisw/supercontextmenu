import { expect, rows, test, type MenuPage } from '../menu-page';

const press = async (menu: MenuPage, key: string, times: number) => {
  for (let i = 0; i < times; i++) await menu.page.keyboard.press(key);
};

/** 60 rows, of which one has a submenu. */
const withSubmenu = (position: number) => {
  const options = rows(60);
  options[position]!.submenu = [{ label: 'inside' }];
  return options;
};

test('the late event of a scroll by the keyboard closes nothing', async ({ menu }) => {
  await menu.start({ options: withSubmenu(30), at: [120, 20] });
  await press(menu, 'ArrowDown', 31);
  await menu.page.keyboard.press('ArrowRight');
  await menu.page.waitForTimeout(300);
  const state = await menu.state();
  expect(state.open).toBe('Row 30');
  expect(state.levels).toHaveLength(2);
});

test('a submenu closes when its list scrolls for an arrow key', async ({ menu }) => {
  await menu.start({ options: withSubmenu(3), at: [120, 20] });
  for (const label of ['Row 3', 'inside', 'Row 3']) await menu.row(label).hover();
  await press(menu, 'ArrowDown', 14); // Row 17 is the last one that fits
  expect(await menu.state()).toMatchObject({ active: 'Row 17', open: 'Row 3' });
  await press(menu, 'ArrowDown', 2);
  const state = await menu.state();
  expect(state).toMatchObject({ active: 'Row 19', open: '' });
  expect(state.levels).toHaveLength(1);
});

test('a key right after scrolling does not hide the scrolling from the menu', async ({ menu }) => {
  await menu.start({ options: withSubmenu(3), at: [120, 20] });
  for (const label of ['Row 3', 'inside', 'Row 3']) await menu.row(label).hover();
  // Both happen before the scroll event arrives.
  await menu.list(0).evaluate((list) => {
    list.scrollTop = 40;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  });
  await expect.poll(async () => (await menu.state()).levels.length).toBe(1);
});

test('wrapping around scrolls back to the first row', async ({ menu }) => {
  await menu.start({ options: rows(60), at: [120, 20] });
  await press(menu, 'ArrowUp', 1);
  expect((await menu.row('Row 59').boundingBox())!.y).toBeLessThanOrEqual(568);
  await press(menu, 'ArrowDown', 1);
  expect((await menu.state()).active).toBe('Row 0');
  expect((await menu.row('Row 0').boundingBox())!.y).toBeGreaterThanOrEqual(0);
});
