import { expect, rows, test } from '../menu-page';

// One decimal is a tolerance of 0.05 pixels. Browsers store widths in fractions of a pixel.

test('a submenu opens beside its parent row', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  const [parent, submenu] = [await menu.box(0), await menu.box(1)];
  expect(submenu.x).toBeCloseTo(parent.right, 1);
  expect(submenu.y).toBe(112);
});

test('a menu that does not fit flips over the pointer', async ({ menu }) => {
  await menu.start({ at: [890, 590] });
  const box = await menu.box(0);
  expect(box.right).toBeCloseTo(890, 1);
  expect(box.bottom).toBeCloseTo(590, 1);
});

test('a submenu that does not fit opens on the left', async ({ menu }) => {
  await menu.start({ at: [860, 80] });
  await menu.row('More').hover();
  const [parent, submenu] = [await menu.box(0), await menu.box(1)];
  expect(parent.right).toBeCloseTo(860, 1);
  expect(submenu.right).toBeCloseTo(parent.x, 1);
});

test('a submenu that does not fit below lines up its last row', async ({ menu }) => {
  await menu.start({ options: [{ label: 'A' }, { label: 'More', submenu: rows(6) }], at: [300, 590] });
  await menu.row('More').hover();
  const parentRow = (await menu.row('More').boundingBox())!;
  const lastRow = (await menu.row('Row 5').boundingBox())!;
  expect(parentRow.y).toBeCloseTo(552, 1);
  expect(lastRow.y).toBeCloseTo(552, 1);
});

test('a menu that is too tall fills the window and scrolls', async ({ menu }) => {
  await menu.start({ options: rows(20), at: [120, 300] });
  expect(await menu.box(0)).toMatchObject({ y: 0, height: 600 });
  const { content, visible } = await menu.list(0).evaluate((list) => ({ content: list.scrollHeight, visible: list.clientHeight }));
  expect(content).toBeGreaterThan(visible);
});

test('a menu that is too wide sticks to the left edge', async ({ menu }) => {
  await menu.start({ options: [{ label: 'x'.repeat(120) }], at: [450, 80] });
  expect((await menu.box(0)).x).toBe(0);
});

test('on a scrolled page, the visible part counts', async ({ menu }) => {
  await menu.start({ css: 'body{height:3000px}', at: null });
  await menu.page.evaluate(() => window.scrollTo(0, 1000));
  await menu.page.waitForTimeout(200);
  await menu.openAt(120, 80);
  expect((await menu.box(0)).y).toBe(80);
  await menu.openAt(700, 590);
  expect((await menu.box(0)).bottom).toBeCloseTo(590, 1);
});
