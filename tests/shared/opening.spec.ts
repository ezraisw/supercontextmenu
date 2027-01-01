import { expect, test } from '../menu-page';

test('opens at the pointer', async ({ menu, target }) => {
  await menu.start();
  // The separator takes 16 pixels less in ContextMenu.
  expect(await menu.box(0)).toMatchObject({ x: 120, y: 80, height: target === 'ContextMenu' ? 150 : 166 });
});

test('opening again replaces the menu', async ({ menu }) => {
  await menu.start();
  await menu.openAt(300, 200);
  expect((await menu.state()).levels).toHaveLength(1);
  expect(await menu.box(0)).toMatchObject({ x: 300, y: 200 });
});

test('Escape closes the menu', async ({ menu }) => {
  await menu.start();
  expect(await menu.isOpen()).toBe(true);
  await menu.page.keyboard.press('Escape');
  expect(await menu.isOpen()).toBe(false);
});

test('a press outside closes the menu', async ({ menu }) => {
  await menu.start();
  await menu.page.mouse.click(700, 500);
  expect(await menu.isOpen()).toBe(false);
});

test('scrolling the window closes the menu', async ({ menu }) => {
  await menu.start({ css: 'body{height:3000px}' });
  await menu.page.mouse.move(700, 500);
  expect(await menu.isOpen()).toBe(true);
  await menu.page.mouse.wheel(0, 100);
  await expect.poll(() => menu.isOpen()).toBe(false);
});

test('resizing the window closes the menu', async ({ menu }) => {
  await menu.start();
  await menu.page.setViewportSize({ width: 800, height: 600 });
  await expect.poll(() => menu.isOpen()).toBe(false);
});

test('a press inside keeps the menu open', async ({ menu }) => {
  await menu.start();
  await menu.row('Off').click();
  expect(await menu.isOpen()).toBe(true);
  const box = await menu.box(0);
  await menu.page.mouse.click(box.x + 20, box.y + 3);
  expect(await menu.isOpen()).toBe(true);
});

test('scrolling something else on the page keeps the menu open', async ({ menu }) => {
  await menu.start({
    body: '<div id="box" style="position:absolute;left:400px;top:100px;width:200px;height:100px;overflow:auto"><div style="height:2000px"></div></div>',
  });
  const scrolled = await menu.page.locator('#box').evaluate((box) => (box.scrollTop = 300));
  expect(scrolled).toBe(300);
  await menu.page.waitForTimeout(200);
  expect(await menu.isOpen()).toBe(true);
});

test('a page that drops its content can open the next menu', async ({ menu }) => {
  await menu.start();
  await menu.page.evaluate(() => (document.body.innerHTML = ''));
  expect(await menu.isOpen()).toBe(false);
  await menu.openAt(300, 200);
  expect((await menu.state()).levels).toHaveLength(1);
  await menu.page.waitForTimeout(200);
  expect(menu.errors).toBe(0);
});
