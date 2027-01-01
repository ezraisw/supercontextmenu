import { expect, LONG_LABEL, nested, rows, test } from '../menu-page';

const both = () => [{ label: 'Both', action: true, submenu: [{ label: 'y' }] }, { label: 'Plain' }];

test('hovering a row highlights it', async ({ menu }) => {
  await menu.start();
  await menu.row('Add').hover();
  expect((await menu.state()).active).toBe('Add');
});

test('hovering a row opens its submenu at once', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  expect(await menu.state()).toEqual({ levels: ['Add|More|-|Off|Last', 'Sub one|Sub two'], active: '', open: 'More' });
});

test('coming back from the submenu highlights the parent row', async ({ menu }) => {
  await menu.start();
  for (const label of ['More', 'Sub one', 'More']) await menu.row(label).hover();
  const state = await menu.state();
  expect(state).toMatchObject({ active: 'More', open: 'More' });
  expect(state.levels).toHaveLength(2);
});

test('hovering another usable row closes the submenu', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await menu.row('Last').hover();
  const state = await menu.state();
  expect(state.active).toBe('Last');
  expect(state.levels).toHaveLength(1);
});

test('hovering a disabled row leaves the submenu open', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await menu.row('Off').hover();
  const state = await menu.state();
  expect(state).toMatchObject({ active: '', open: 'More' });
  expect(state.levels).toHaveLength(2);
});

test('hovering a separator leaves the submenu open', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await menu.rows(0).nth(2).hover();
  const state = await menu.state();
  expect(state.open).toBe('More');
  expect(state.levels).toHaveLength(2);
});

test('scrolling a list closes its submenu', async ({ menu }) => {
  const options = rows(60);
  options[3]!.submenu = [{ label: 'inside' }];
  await menu.start({ options, at: [100, 20] });
  await menu.row('Row 3').hover();
  expect((await menu.state()).levels).toHaveLength(2);
  await menu.page.mouse.wheel(0, 200);
  await expect.poll(async () => (await menu.state()).levels.length).toBe(1);
});

test('scrolling a list closes its submenu while the mouse is in the submenu', async ({ menu }) => {
  const options = rows(60);
  options[3]!.submenu = [{ label: 'inside' }];
  await menu.start({ options, at: [100, 20] });
  await menu.row('Row 3').hover();
  await menu.row('inside').hover();
  await menu.list(0).evaluate((list) => (list.scrollTop = 200));
  await expect.poll(async () => (await menu.state()).levels.length).toBe(1);
});

test('scrolling a list highlights the row that comes under the mouse', async ({ menu }) => {
  await menu.start({ options: rows(60), at: [100, 20] });
  await menu.row('Row 3').hover();
  await menu.page.mouse.wheel(0, 224);
  await expect.poll(async () => (await menu.state()).active).toBe('Row 10');
  await menu.page.mouse.move(700, 500);
  await expect.poll(async () => (await menu.state()).active).toBe('');
});

test('moving inside a row does not take the highlight back from the keyboard', async ({ menu }) => {
  await menu.start();
  await menu.row('Add').hover();
  await menu.page.keyboard.press('ArrowDown');
  const row = (await menu.row('Add').boundingBox())!;
  await menu.page.mouse.move(row.x + row.width / 2 + 3, row.y + row.height / 2);
  await menu.page.waitForTimeout(200);
  expect((await menu.state()).active).toBe('More');
});

test('moving from a row onto an iframe removes the highlight', async ({ menu }) => {
  await menu.start({
    options: [{ label: LONG_LABEL }],
    body: '<iframe srcdoc="inside" style="position:absolute;left:400px;top:0;width:300px;height:300px;border:0"></iframe>',
  });
  await menu.page.mouse.move(200, 100);
  expect((await menu.state()).active).toBe(LONG_LABEL);
  await menu.page.mouse.move(600, 250);
  await expect.poll(async () => (await menu.state()).active).toBe('');
});

test('a click runs the action and leaves the menu open', async ({ menu }) => {
  await menu.start();
  await menu.row('Last').click();
  expect(await menu.log()).toEqual([{ label: 'Last', levels: 1 }]);
  expect(await menu.isOpen()).toBe(true);
});

test('a click closes deeper levels before the action runs', async ({ menu }) => {
  await menu.start({ options: both() });
  await menu.row('Both').hover();
  expect((await menu.state()).levels).toHaveLength(2);
  await menu.row('Both').click();
  expect(await menu.log()).toEqual([{ label: 'Both', levels: 1 }]);
  expect((await menu.state()).levels).toHaveLength(1);

  const row = (await menu.row('Both').boundingBox())!;
  await menu.page.mouse.move(row.x + row.width / 2 + 3, row.y + row.height / 2);
  await menu.page.waitForTimeout(200);
  expect((await menu.state()).levels).toHaveLength(1);
});

test('clicking a row without an action does nothing', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await menu.row('More').click();
  expect((await menu.state()).levels).toHaveLength(2);
  expect(await menu.log()).toEqual([]);
});

test('clicking a disabled row does nothing', async ({ menu }) => {
  await menu.start();
  await menu.row('Off').click();
  expect(await menu.log()).toEqual([]);
  expect(await menu.isOpen()).toBe(true);
});

test('a disabled row neither opens its submenu nor shows an arrow', async ({ menu }) => {
  await menu.start({ options: [{ label: 'Off', disabled: true, submenu: [{ label: 'inside' }] }] });
  await menu.row('Off').hover();
  expect((await menu.state()).levels).toHaveLength(1);
  expect(await menu.row('Off').evaluate((row) => getComputedStyle(row, '::after').content)).toBe('none');
});

test('an empty menu says so', async ({ menu }) => {
  await menu.start({ options: [] });
  expect((await menu.state()).levels).toEqual(['< Empty >']);
});

test('an empty submenu says so', async ({ menu }) => {
  await menu.start({ options: [{ label: 'More', submenu: [] }] });
  await menu.row('More').hover();
  expect((await menu.state()).levels).toEqual(['More', '< Empty >']);
});

test('rows without a label show no text', async ({ menu }) => {
  await menu.start({ options: [{ label: null }, {}, { label: '' }, { icon: 'fa fa-plus' }] });
  await expect(menu.rows(0)).toHaveCount(4);
  await expect(menu.list(0).locator('span')).toHaveCount(0);
  await expect(menu.list(0).locator('i')).toHaveCount(1);
  await menu.page.waitForTimeout(200);
  expect(menu.errors).toBe(0);
});

test('an action can open another menu', async ({ menu }) => {
  const next = [{ label: 'Second', submenu: [{ label: 'deep' }] }];
  await menu.start({ options: [{ label: 'Next', action: { open: next, at: [300, 200] } }, ...nested()] });
  await menu.row('Next').click();
  await menu.row('Second').hover();
  expect((await menu.state()).levels).toEqual(['Second', 'deep']);
  await menu.page.waitForTimeout(200);
  expect(menu.errors).toBe(0);
});
