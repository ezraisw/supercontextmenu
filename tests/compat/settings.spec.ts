import { expect, rows, test, type MenuPage } from '../menu-page';

/** The sizes of a level as the browser computed them. */
const sizes = (menu: MenuPage, level: number) =>
  menu.list(level).evaluate((list) => {
    const { minWidth, maxHeight, zIndex } = getComputedStyle(list.parentElement!);
    return { minWidth, maxHeight, zIndex };
  });

test('autoClose closes the menu before the action runs', async ({ menu }) => {
  await menu.start({ settings: { autoClose: true } });
  await menu.row('Last').click();
  expect(await menu.log()).toEqual([{ label: 'Last', levels: 0 }]);
});

test('autoClose is read when a row is clicked', async ({ menu }) => {
  await menu.start();
  await menu.page.evaluate(() => (window.superCm.settings.autoClose = true));
  await menu.row('Last').click();
  expect(await menu.isOpen()).toBe(false);
});

test('sizes can be numbers of pixels', async ({ menu }) => {
  await menu.start({ settings: { minWidth: 300, maxHeight: 120, zIndex: 900 } });
  await menu.row('More').hover();
  expect(await sizes(menu, 0)).toEqual({ minWidth: '300px', maxHeight: '120px', zIndex: '900' });
  expect(await sizes(menu, 1)).toEqual({ minWidth: '300px', maxHeight: '120px', zIndex: '901' });
});

test('minWidth can be a CSS length', async ({ menu }) => {
  await menu.start({ settings: { minWidth: '20em' } });
  expect((await menu.box(0)).width).toBe(320);
});

for (const maxHeight of ['50vh', '50%']) {
  test(`maxHeight can be ${maxHeight}`, async ({ menu }) => {
    await menu.start({ options: rows(40), settings: { maxHeight } });
    expect((await menu.box(0)).height).toBe(300);
  });
}

test('sizes are read at every redraw', async ({ menu }) => {
  await menu.start();
  await menu.page.evaluate(() => Object.assign(window.superCm.settings, { minWidth: 300, maxHeight: 100, zIndex: 7 }));
  expect((await menu.box(0)).height).toBe(166);
  await menu.page.evaluate(() => window.superCm.updateMenu());
  expect(await sizes(menu, 0)).toEqual({ minWidth: '300px', maxHeight: '100px', zIndex: '7' });
});

test('searchBar is read when a menu opens', async ({ menu }) => {
  await menu.start();
  await menu.page.evaluate(() => {
    window.superCm.settings.searchBar = true;
    window.superCm.updateMenu();
  });
  await expect(menu.input).toHaveCount(0);
  await menu.openAt(300, 200);
  await expect(menu.input).toHaveCount(1);
});

test('replacing the settings object has no effect', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.evaluate(() => (window.superCm.settings = { searchBar: true }));
  await menu.openAt(120, 80);
  expect(await menu.isOpen()).toBe(true);
  await expect(menu.input).toHaveCount(0);
});
