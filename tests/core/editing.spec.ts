import { expect, nested, rows, test, type MenuPage, type Option } from '../menu-page';

/** The options with their label in lower case as id. */
const named = (options: Option[] = nested()): Option[] =>
  options.map((option) => ({
    ...option,
    ...(option.label ? { id: String(option.label).toLowerCase() } : {}),
    ...(option.submenu ? { submenu: named(option.submenu) } : {}),
  }));

const levels = async (menu: MenuPage) => (await menu.state()).levels;
const addFirst = (menu: MenuPage) => menu.page.evaluate(() => window.menu.add({ label: 'First' }, { before: 'add' }));

test('an edit shows at once', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.page.evaluate(() => window.menu.update('add', { label: 'New' }));
  expect(await levels(menu)).toEqual(['New|More|-|Off|Last']);
});

test('an edit of a closed menu shows when it opens', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.page.evaluate(() => {
    window.menu.close();
    window.menu.update('add', { label: 'New' });
    window.menu.remove('last');
    window.menu.open({ pageX: 50, pageY: 50 });
  });
  expect(await levels(menu)).toEqual(['New|More|-|Off']);
});

test('an action receives the same item object after an update', async ({ menu }) => {
  await menu.start({ options: named(), at: null });
  await menu.page.evaluate(() => {
    const seen: object[] = [];
    window.options[0].action = (item: any) => {
      window.log.push({ label: `${item.label} ${seen.length === 0 || seen[0] === item}`, levels: 0 });
      seen.push(item);
      window.menu.update(item, { label: 'Changed' });
    };
  });
  await menu.openAt(120, 80);
  await menu.row('Add').click();
  await menu.row('Changed').click();
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['Add true', 'Changed true']);
});

test('an action receives the menu', async ({ menu }) => {
  await menu.start({ options: named(), at: null });
  await menu.page.evaluate(() => {
    window.options[0].action = (_item: any, menu: any) => window.log.push({ label: String(menu === window.menu), levels: 0 });
  });
  await menu.openAt(120, 80);
  await menu.row('Add').click();
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['true']);
});

test('a highlight by keyboard stays with its row', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.page.keyboard.press('ArrowDown');
  await addFirst(menu);
  expect((await menu.state()).active).toBe('Add');
});

test('a highlight by keyboard goes away with its row', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.page.keyboard.press('ArrowDown');
  await menu.page.evaluate(() => window.menu.remove('add'));
  expect((await menu.state()).active).toBe('');
});

test('a highlight by mouse goes to the row under the mouse', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.row('Add').hover();
  await addFirst(menu);
  expect((await menu.state()).active).toBe('First');
});

test('an open submenu moves along with its row', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.row('More').hover();
  await addFirst(menu);
  expect((await menu.state()).open).toBe('More');
  expect((await menu.box(1)).y).toBe(144);
});

const closing: [string, () => void][] = [
  ['its row is removed', () => window.menu.remove('more')],
  ['its row is disabled', () => window.menu.update('more', { disabled: true })],
  ['its row loses the submenu', () => window.menu.update('more', { items: undefined })],
  ['its row becomes a separator', () => window.menu.update('more', { separator: true })],
];
for (const [name, edit] of closing) {
  test(`a submenu closes when ${name}`, async ({ menu }) => {
    await menu.start({ options: named() });
    await menu.row('More').hover();
    expect(await levels(menu)).toHaveLength(2);
    await menu.page.evaluate(edit);
    expect(await levels(menu)).toHaveLength(1);
  });
}

test('setItems keeps a submenu open if its id is still there', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.row('More').hover();
  await menu.page.evaluate(() =>
    window.menu.setItems([{ id: 'new', label: 'New' }, { id: 'less', label: 'Less' }, { id: 'more', label: 'More', items: [{ label: 'Other' }] }]),
  );
  expect(await levels(menu)).toEqual(['New|Less|More', 'Other']);
});

test('setItems closes a submenu if its id is gone', async ({ menu }) => {
  await menu.start({ options: named() });
  await menu.row('More').hover();
  await menu.page.evaluate(() => window.menu.setItems([{ label: 'A' }, { label: 'B', items: [{ label: 'Other' }] }]));
  expect(await levels(menu)).toEqual(['A|B']);
});

test('without ids, setItems recognizes rows by their position', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await menu.page.evaluate(() => window.menu.setItems([{ label: 'A' }, { label: 'B', items: [{ label: 'Other' }] }]));
  expect(await levels(menu)).toEqual(['A|B', 'Other']);
});

test('without ids, a removed row is not mistaken for the next one', async ({ menu }) => {
  await menu.start({ options: [{ label: 'A', submenu: [{ label: 'of A' }] }, { label: 'B', submenu: [{ label: 'of B' }] }] });
  await menu.row('A').hover();
  await menu.page.evaluate(() => window.menu.remove(window.menu.items[0]!));
  expect(await levels(menu)).toEqual(['B']);
});

test('setItems with a duplicate id changes nothing', async ({ menu }) => {
  await menu.start({ options: named() });
  const message = await menu.page.evaluate(() => {
    try {
      window.menu.setItems([{ id: 'x' }, { id: 'x' }]);
      return '';
    } catch (error) {
      return (error as Error).message;
    }
  });
  expect(message).toBe('Duplicate id "x"');
  expect(await levels(menu)).toEqual(['Add|More|-|Off|Last']);
});

test('an edit keeps the scroll position', async ({ menu }) => {
  await menu.start({ options: named(rows(60)) });
  await menu.list(0).evaluate((list) => (list.scrollTop = 300));
  await menu.page.evaluate(() => window.menu.update('row 20', { label: 'Changed' }));
  expect(await menu.list(0).evaluate((list) => list.scrollTop)).toBe(300);
  await expect(menu.row('Changed')).toBeVisible();
});

test('an edit keeps the search text and searches again', async ({ menu }) => {
  await menu.start({ options: named(), settings: { searchBar: true } });
  await menu.page.keyboard.type('a');
  await menu.page.evaluate(() => window.menu.add({ label: 'Banana' }));
  expect(await levels(menu)).toEqual(['Add|Last|Banana']);
  await expect(menu.input).toHaveValue('a');
});

test('a menu that grows stays in the window', async ({ menu }) => {
  await menu.start({ options: rows(2), at: [100, 500] });
  await menu.page.evaluate(() => window.menu.add([{ label: 'c' }, { label: 'd' }, { label: 'e' }]));
  expect((await menu.box(0)).y).toBe(328);
});

test('an action can remove its own item', async ({ menu }) => {
  await menu.start({ options: named(), at: null });
  await menu.page.evaluate(() => (window.options[0].action = (item: any, menu: any) => menu.remove(item)));
  await menu.openAt(120, 80);
  await menu.row('Add').click();
  expect(await levels(menu)).toEqual(['More|-|Off|Last']);
  await menu.page.mouse.move(700, 500);
  await menu.page.keyboard.press('ArrowDown');
  expect((await menu.state()).active).toBe('More');
  await menu.page.waitForTimeout(200);
  expect(menu.errors).toBe(0);
});

test('a row that comes under the mouse by an edit reacts to the next movement', async ({ menu }) => {
  await menu.start({ options: named(), at: null });
  await menu.page.evaluate(() => (window.options[0].action = (item: any, menu: any) => menu.remove(item)));
  await menu.openAt(120, 80);
  const row = (await menu.row('Add').boundingBox())!;
  const [x, y] = [row.x + row.width / 2, row.y + row.height / 2];
  await menu.page.mouse.click(x, y);
  await menu.page.waitForTimeout(500);
  expect(await levels(menu)).toEqual(['More|-|Off|Last']);
  await menu.page.mouse.move(x + 3, y);
  expect(await levels(menu)).toHaveLength(2);
});
