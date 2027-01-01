import { expect, rows, test, type MenuPage } from '../menu-page';

// Things that pages could do with the old version although nobody documented them.

const levels = async (menu: MenuPage) => (await menu.state()).levels;
const addStyle = (menu: MenuPage, content: string) => menu.page.addStyleTag({ content });

test('the menu is closed when handlers of the page on document run', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.evaluate(() => {
    const note = (event: Event) => window.log.push({ label: `${event.type} ${window.superCm.isOpen()}`, levels: 0 });
    for (const name of ['keydown', 'mousedown']) document.addEventListener(name, note);
  });
  await menu.openAt(120, 80);
  await menu.page.keyboard.press('Escape');
  await menu.openAt(120, 80);
  await menu.page.mouse.click(700, 500);
  // Each right-click also starts with a press.
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['mousedown false', 'keydown false', 'mousedown false', 'mousedown false']);
});

test('a resize that only jQuery triggers leaves the menu where it is, and a real event closes it', async ({ menu }) => {
  await menu.start({ jquery: true });
  await menu.page.evaluate(() => window.jQuery(window).trigger('resize'));
  await menu.page.waitForTimeout(100);
  expect(await menu.isOpen()).toBe(menu.both(false, true));
  if (await menu.isOpen()) expect(await menu.box(0)).toMatchObject({ x: 120, y: 80 });

  await menu.openAt(120, 80);
  await menu.page.evaluate(() => window.dispatchEvent(new Event('resize')));
  expect(await menu.isOpen()).toBe(false);
});

test('the margin of a menu moves it', async ({ menu }) => {
  await menu.start({ at: null });
  await addStyle(menu, '.context-menu{margin:10px 0 0 10px}');
  await menu.openAt(120, 80);
  expect(await menu.box(0)).toMatchObject({ x: 130, y: 90 });
});

for (const from of ['scale(.5)', 'translateY(-20px)']) {
  test(`an opening animation with ${from} ends at the pointer`, async ({ menu }) => {
    await menu.start({ at: null });
    await addStyle(menu, `@keyframes pop{from{transform:${from}}} .context-menu{animation:pop .15s}`);
    await menu.openAt(120, 80);
    await menu.row('More').hover();
    await menu.page.waitForTimeout(400);
    expect(await menu.box(0)).toMatchObject({ x: 120, y: 80 });
    expect((await menu.box(1)).y).toBe(112);
  });
}

test('page CSS can set the minimum width, also before the stylesheet of the menu', async ({ menu }) => {
  await menu.start({ css: '.context-menu{min-width:250px}' });
  expect((await menu.box(0)).width).toBe(250);
});

test('a list that Tab can reach shows its focus', async ({ menu, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium reaches scrolling lists without a tabindex');
  await menu.start({ options: rows(60) });
  await menu.page.keyboard.press('Tab');
  const list = menu.list(0);
  await expect(list).toBeFocused();
  expect(await list.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('auto');
});

test('addMenuOption takes null as the first position', async ({ menu }) => {
  await menu.start({ options: rows(2) });
  await menu.page.evaluate(() => {
    window.superCm.addMenuOption(0, { label: 'X' }, null);
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['X|Row 0|Row 1']);
});

test('addMenuOptions takes a single option', async ({ menu }) => {
  await menu.start({ options: rows(2) });
  await menu.page.evaluate(() => {
    window.superCm.addMenuOptions(0, { label: 'X' }, 1);
    window.superCm.addMenuOptions(0, { label: 'Y' });
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['Row 0|X|Row 1|Y']);
});

test('an icon can be an array of classes', async ({ menu }) => {
  await menu.start({ options: [{ label: 'A', icon: ['fa', 'fa-plus'] as unknown as string }] });
  await expect(menu.list(0).locator('i.option-icon.fa.fa-plus')).toHaveCount(1);
});

test('a menu has its full height on a page without a doctype', async ({ menu }) => {
  await menu.start({ noDoctype: true, at: [120, 30] });
  expect((await menu.box(0)).height).toBe(166);
});
