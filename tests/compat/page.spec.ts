import { expect, test, type MenuPage } from '../menu-page';

const field = '<input id="field" style="position:absolute;left:500px;top:300px">';
const openByScript = (menu: MenuPage) => menu.page.evaluate(() => window.openMenu(window.options, { pageX: 120, pageY: 80 }));
/** The id or tag name of the element with focus. */
const focused = (menu: MenuPage) => menu.page.evaluate(() => document.activeElement!.id || document.activeElement!.tagName);

test('createMenu accepts a jQuery event', async ({ menu }) => {
  await menu.start({ jquery: true });
  expect(await menu.page.evaluate(() => typeof window.jQuery)).toBe('function');
  expect(await menu.box(0)).toMatchObject({ x: 120, y: 80 });
});

test('opening leaves focus on the page, and pressing a row takes it away', async ({ menu }) => {
  await menu.start({ body: field, at: null });
  await menu.page.focus('#field');
  await openByScript(menu);
  expect(await focused(menu)).toBe('field');
  await menu.row('Off').click();
  expect(await focused(menu)).toBe('BODY');
});

test('pressing a row takes focus away from the search box', async ({ menu }) => {
  await menu.start({ settings: { searchBar: true } });
  expect(await focused(menu)).toBe('INPUT');
  await menu.row('Add').click();
  expect(await focused(menu)).toBe('BODY');
});

test('the menu works while a text area of the page has focus', async ({ menu }) => {
  await menu.start({ body: '<textarea id="text" style="position:absolute;left:500px;top:300px">ab</textarea>', at: null });
  await menu.page.locator('#text').evaluate((text: HTMLTextAreaElement) => {
    text.focus();
    text.setSelectionRange(1, 1);
  });
  await openByScript(menu);
  for (const key of ['ArrowDown', 'Enter', 'ArrowLeft', 'Z']) await menu.page.keyboard.press(key);
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['Add']);
  await expect(menu.page.locator('#text')).toHaveValue('Zab');
  expect(await focused(menu)).toBe('text');
});

test('a click by script runs the action, and the page sees it', async ({ menu }) => {
  await menu.start();
  await menu.page.evaluate(() => document.addEventListener('click', () => window.log.push({ label: 'page', levels: 0 })));
  await menu.row('Add').evaluate((row: HTMLElement) => row.click());
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['Add', 'page']);
});

test('presses inside the menu do not reach the page', async ({ menu }) => {
  await menu.start();
  await menu.page.evaluate(() => document.body.addEventListener('mousedown', () => window.log.push({ label: 'press', levels: 0 })));
  await menu.row('Off').click();
  expect(await menu.log()).toHaveLength(menu.both(1, 0));
});
