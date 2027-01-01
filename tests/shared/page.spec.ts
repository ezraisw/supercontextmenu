import { expect, rows, test } from '../menu-page';

test('handlers of the page on document see which keys the menu uses', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.evaluate(() => {
    document.addEventListener('keydown', (event) => window.log.push({ label: `${event.key} ${event.defaultPrevented}`, levels: 0 }));
  });
  await menu.openAt(120, 80);
  for (const key of ['ArrowDown', 'ArrowUp', 'a']) await menu.page.keyboard.press(key);
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['ArrowDown true', 'ArrowUp true', 'a false']);
});

test('scrolling highlights the row under a mouse that has not moved since the menu opened', async ({ menu }) => {
  await menu.start({ options: rows(60), at: null });
  await menu.page.mouse.move(140, 400);
  await menu.page.evaluate(() => window.openMenu(window.options, { pageX: 100, pageY: 20 }));
  await menu.page.mouse.wheel(0, 224);
  await expect.poll(async () => (await menu.state()).active).toBe('Row 19');
});
