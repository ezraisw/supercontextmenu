import { expect, rows, test } from '../menu-page';

// Test browsers hide their scrollbars. These settings bring them back.
test.use({
  launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'], firefoxUserPrefs: { 'widget.gtk.overlay-scrollbars.enabled': false } },
});
test.skip(({ browserName, headless }) => browserName === 'firefox' && headless, 'Firefox only has scrollbars with --headed');

// The menu prevents the default of presses inside it, and that must not reach the scrollbar.
test('the scrollbar of a long menu can be dragged', async ({ menu }) => {
  await menu.start({ options: rows(60) });
  const { width, visible } = await menu.list(0).evaluate((list: HTMLElement) => ({ width: list.offsetWidth, visible: list.clientWidth }));
  expect(width).toBeGreaterThan(visible);

  const box = await menu.box(0);
  await menu.page.mouse.move(box.right - 3, 40);
  await menu.page.mouse.down();
  await menu.page.mouse.move(box.right - 3, 200, { steps: 4 });
  await menu.page.mouse.up();
  expect(await menu.list(0).evaluate((list) => list.scrollTop)).toBeGreaterThan(100);
  expect(await menu.isOpen()).toBe(true);
});
