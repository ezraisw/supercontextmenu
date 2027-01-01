import { expect, rows, test, type MenuPage, type Option } from '../menu-page';

const settings = { searchBar: true };
const labels = async (menu: MenuPage) => (await menu.log()).map((entry) => entry.label);

test('an opening animation of the page does not move the menu', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.addStyleTag({ content: '@keyframes pop{from{transform:scale(.5)}} .scm-menu{animation:pop .15s}' });
  await menu.openAt(120, 80);
  await menu.page.waitForTimeout(400);
  expect(await menu.box(0)).toMatchObject({ x: 120, y: 80 });
});

test('in a scrolled list, Enter runs the first result and not the one under the mouse', async ({ menu }) => {
  const options: Option[] = rows(60).map((_, i) => ({ label: `${i % 5 === 0 ? 'Delete' : 'Open'} ${i}`, action: true }));
  await menu.start({ options, settings, at: [100, 20] });
  await menu.page.mouse.move(140, 300);
  await menu.page.mouse.wheel(0, 900);
  await expect.poll(() => menu.list(0).evaluate((list) => list.scrollTop)).toBe(900);
  await menu.page.keyboard.type('d');
  await menu.page.waitForTimeout(400);
  expect((await menu.state()).active).toBe('Delete 0');
  await menu.page.keyboard.press('Enter');
  expect(await labels(menu)).toEqual(['Delete 0']);
});

test('a submenu stays open when an edit makes its scrolled list shorter', async ({ menu }) => {
  const options: Option[] = rows(60).map((option, i) => ({ ...option, id: `row ${i}` }));
  options[55]!.submenu = [{ label: 'inside' }];
  await menu.start({ options, at: [100, 20] });
  await menu.list(0).evaluate((list) => (list.scrollTop = list.scrollHeight));
  await menu.page.waitForTimeout(200);
  await menu.row('Row 55').hover();
  await menu.row('inside').hover();
  await menu.page.evaluate(() => window.menu.setItems(window.menu.items.slice(40)));
  await menu.page.waitForTimeout(300);
  expect(await menu.state()).toMatchObject({ open: 'Row 55' });
});

test('Enter that confirms a composed word in Safari does not run an item', async ({ menu }) => {
  await menu.start({ settings });
  await menu.page.keyboard.type('add');
  // Safari ends the composition before it sends the key. Only the old key code still tells.
  await menu.input.evaluate((input) => {
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    Object.defineProperty(event, 'keyCode', { value: 229 });
    input.dispatchEvent(event);
  });
  expect(await labels(menu)).toEqual([]);
});

const field = '<input id="field" style="position:absolute;left:500px;top:300px">';

test('the page can close a menu with a search box while it opens', async ({ menu }) => {
  await menu.start({ settings, body: field, at: null });
  await menu.page.focus('#field');
  const error = await menu.page.evaluate(() => {
    document.getElementById('field')!.addEventListener('blur', () => window.menu.close());
    try {
      window.openMenu(window.options, { pageX: 120, pageY: 80 });
      return null;
    } catch (error) {
      return String(error);
    }
  });
  expect(error).toBe(null);
  expect(await menu.isOpen()).toBe(false);
});

// Each of these closes a submenu that has the focus, so the focus moves to the first menu.
const closing: Record<string, (menu: MenuPage) => Promise<unknown>> = {
  'pressing Left': (menu) => menu.page.keyboard.press('ArrowLeft'),
  'hovering another row': (menu) => menu.row('Row 0').hover(),
  'removing the row': (menu) => menu.page.evaluate(() => window.menu.remove(window.menu.items[1]!)),
  'scrolling the list': (menu) => menu.list(0).evaluate((list) => (list.scrollTop = 100)),
};
for (const [name, close] of Object.entries(closing)) {
  test(`the page can close the menu when ${name} moves the focus`, async ({ menu }) => {
    const options = rows(60);
    options[1]!.submenu = [{ label: 'inside' }];
    await menu.start({ options, at: [120, 20] });
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await menu.page.keyboard.press(key);
    await menu.page.evaluate(() => document.addEventListener('focusin', () => window.menu.close()));
    await close(menu);
    await expect.poll(() => menu.isOpen()).toBe(false);
    await menu.page.waitForTimeout(200);
    expect(menu.errors).toBe(0);
  });
}

test('Right does not move the focus into a submenu that is already open', async ({ menu }) => {
  await menu.start();
  for (const label of ['More', 'Sub one', 'More']) await menu.row(label).hover();
  await menu.page.keyboard.press('ArrowRight');
  await expect(menu.list(0)).toBeFocused();
});

test('the focus goes back to an SVG element too', async ({ menu }) => {
  await menu.start({ body: '<svg id="picture" tabindex="0" width="50" height="50" style="position:absolute;left:500px;top:300px"></svg>', at: null });
  await menu.page.focus('#picture');
  await menu.page.evaluate(() => window.openMenu(window.options, { pageX: 120, pageY: 80 }));
  await menu.page.keyboard.press('Escape');
  await expect(menu.page.locator('#picture')).toBeFocused();
});

test('search does not look inside a separator', async ({ menu }) => {
  await menu.start({ settings, options: [{ label: 'Pear' }, { separator: true, submenu: [{ label: 'Apple' }] }] });
  await menu.page.keyboard.type('apple');
  expect((await menu.state()).levels).toEqual(['< Empty >']);
});
