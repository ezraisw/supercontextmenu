import { expect, fruit, nested, rows, test, type MenuPage, type Start } from '../menu-page';

// Each test compares one exact result. `menu.both` holds the one of the old code and the one of the new code,
// so a test passes on the old code only if the bug really shows up. The tests for one bug share a number, here
// and in tests/compat/bugs.spec.ts.

const searchBar = { searchBar: true };
const labels = async (menu: MenuPage) => (await menu.log()).map((entry) => entry.label);
const active = async (menu: MenuPage) => (await menu.state()).active;
const levelCount = async (menu: MenuPage) => (await menu.state()).levels.length;

/** Errors on the page arrive late, so this gives them time. */
async function errors(menu: MenuPage): Promise<number> {
  await menu.page.waitForTimeout(200);
  return menu.errors;
}

/** Layout bugs also have to be fixed when the new script runs with the old stylesheet. */
function withBothStylesheets(name: string, run: (menu: MenuPage, look: Pick<Start, 'oldStylesheet'>) => Promise<void>) {
  test(name, ({ menu }) => run(menu, {}));
  test(`${name}, with the old stylesheet`, async ({ menu, target }) => {
    test.skip(target !== 'superCm', 'only the new superCm can have the other stylesheet');
    await run(menu, { oldStylesheet: true });
  });
}

test('bug 1, Enter right after opening runs an option', async ({ menu }) => {
  await menu.start();
  await menu.page.keyboard.press('Enter');
  expect(await labels(menu)).toEqual(menu.both(['Last'], []));
});

test('bug 2, Enter in the search box throws', async ({ menu }) => {
  await menu.start({ settings: searchBar });
  await menu.page.keyboard.type('add');
  await menu.page.keyboard.press('Enter');
  expect({ errors: await errors(menu), ran: await labels(menu) }).toEqual(
    menu.both({ errors: 1, ran: [] }, { errors: 0, ran: ['Add'] }),
  );
});

test('bug 2, Down after typing goes to the first result, because it is not highlighted yet', async ({ menu }) => {
  await menu.start({ settings: searchBar, options: [{ label: 'Apple 1' }, { label: 'Apple 2' }] });
  await menu.page.keyboard.type('apple');
  await menu.page.keyboard.press('ArrowDown');
  expect(await active(menu)).toBe(menu.both('Apple 1', 'Apple 2'));
});

test('bug 3, leaving a row after typing throws', async ({ menu }) => {
  await menu.start({ settings: searchBar, options: [{ label: 'Add' }, { label: 'Last' }] });
  // Beside the text. On the text, WebKit doesn't show the bug.
  const row = (await menu.row('Add').boundingBox())!;
  await menu.page.mouse.move(row.x + 5, row.y + row.height / 2);
  await menu.page.keyboard.type('a');
  await menu.page.waitForTimeout(200);
  await menu.page.mouse.move(700, 500);
  expect(await errors(menu)).toBe(menu.both(1, 0));
});

test('bug 3, Enter after the mouse left the menu throws', async ({ menu }) => {
  await menu.start();
  await menu.row('Add').hover();
  await menu.page.mouse.move(700, 500);
  await menu.page.keyboard.press('Enter');
  expect(await errors(menu)).toBe(menu.both(1, 0));
});

test('bug 3, leaving a clicked row with an action and a submenu throws', async ({ menu }) => {
  await menu.start({ options: [{ label: 'Both', action: true, submenu: [{ label: 'y' }] }, { label: 'Plain' }] });
  await menu.row('Both').hover();
  await menu.row('Both').click();
  await menu.row('Plain').hover();
  expect(await errors(menu)).toBe(menu.both(1, 0));
});

test('bug 4, the arrow keys freeze a menu without usable rows', async ({ playwright, browserName, target }) => {
  const inTime = <T>(work: Promise<T>, ms = 2000) =>
    Promise.race([work.then(() => true, () => false), new Promise<boolean>((resolve) => setTimeout(resolve, ms, false))]);

  // A browser of its own, because WebKit needs half a minute to close one with a frozen page.
  const browser = await playwright[browserName].launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 600 }, baseURL: test.info().project.use.baseURL });
  const { MenuPage } = await import('../menu-page');
  const menu = new MenuPage(page, target, browserName);
  await menu.start({ options: [{ label: 'Off', disabled: true }] });
  await inTime(page.keyboard.press('ArrowDown'));
  await inTime(page.keyboard.press('ArrowDown'));
  const answers = await inTime(page.evaluate(() => 1));
  expect(answers).toBe(menu.both(false, true));
  if (answers) expect(await active(menu)).toBe('');
  await inTime(browser.close(), 3000);
});

for (const [key, old] of [['ArrowDown', 0], ['ArrowUp', 3]] as const) {
  test(`bug 5, the first ${key} highlights an unusable row`, async ({ menu }) => {
    await menu.start({ options: [{ separator: true }, { label: 'Off', disabled: true }, { label: 'A' }, { separator: true }] });
    await menu.page.keyboard.press(key);
    expect(await menu.activePosition()).toBe(menu.both(old, 2));
  });
}

test('bug 6, HTML in a label runs scripts', async ({ menu }) => {
  const label = '<img src=x onerror="window.ran=1">';
  await menu.start({ options: [{ label }] });
  await menu.page.waitForTimeout(300);
  const ran = await menu.page.evaluate(() => 'ran' in window);
  expect({ ran, levels: (await menu.state()).levels }).toEqual(menu.both({ ran: true, levels: ['-'] }, { ran: false, levels: [label] }));
});

test('bug 7, searchBarPlaceholder has no effect', async ({ menu }) => {
  await menu.start({ settings: { ...searchBar, searchBarPlaceholder: 'Find it' } });
  await expect(menu.input).toHaveAttribute('placeholder', menu.both('Search...', 'Find it'));
});

withBothStylesheets('bug 8, a positioned body moves the menu', async (menu, look) => {
  await menu.start({ ...look, css: 'body{margin:40px;position:relative}', at: [200, 150] });
  expect(await menu.box(0)).toMatchObject(menu.both({ x: 240, y: 190 }, { x: 200, y: 150 }));
});

test('bug 10, separator false still draws a separator', async ({ menu }) => {
  await menu.start({ options: [{ label: 'A', separator: false }, { label: 'B', separator: null }] });
  expect((await menu.state()).levels).toEqual([menu.both('-|-', 'A|B')]);
});

for (const lineHeight of ['20px', '20.3px']) {
  withBothStylesheets(`bug 11, the arrow keys leave the window, line height ${lineHeight}`, async (menu, look) => {
    await menu.start({ ...look, lineHeight, options: rows(60), at: [120, 20] });
    await menu.page.mouse.move(140, 300);
    expect(await active(menu)).toBe('Row 9');
    for (let i = 0; i < 40; i++) await menu.page.keyboard.press('ArrowDown');
    await menu.page.waitForTimeout(200);
    expect(await active(menu)).toBe('Row 49');
    const row = (await menu.row('Row 49').boundingBox())!;
    expect(row.y >= 0 && row.y + row.height <= 600.1).toBe(menu.both(false, true));
  });
}

withBothStylesheets('bug 12, a long menu with maxHeight jumps to the top', async (menu, look) => {
  await menu.start({ ...look, options: rows(40), settings: { maxHeight: 200 }, at: [120, 350] });
  expect(await menu.box(0)).toMatchObject(menu.both({ y: 0, height: 200 }, { y: 350, height: 200 }));
});

withBothStylesheets('bug 12, a large maxHeight leaves the window', async (menu, look) => {
  await menu.start({ ...look, options: rows(40), settings: { maxHeight: 800 }, at: [120, 300] });
  expect(await menu.box(0)).toMatchObject(menu.both({ y: 0, height: 800 }, { y: 0, height: 600 }));
});

test('bug 13, right-clicking inside the menu reopens it', async ({ menu }) => {
  await menu.start({ native: true });
  await menu.row('Add').click({ button: 'right' });
  expect(await menu.page.evaluate(() => window.opened)).toBe(menu.both(2, 1));
});

test('bug 16, a submenu stays closed after typing', async ({ menu }) => {
  const options = [
    { label: 'Alpha', submenu: [{ label: 'zzz one' }] },
    { label: 'Beta', submenu: [{ label: 'zzz two' }] },
  ];
  await menu.start({ settings: searchBar, options });
  await menu.row('Alpha').hover();
  await menu.page.keyboard.type('a');
  await menu.page.mouse.move(700, 500);
  await menu.row('Alpha').hover();
  expect(await levelCount(menu)).toBe(menu.both(1, 2));
});

test('bug 18, a number as label breaks searching', async ({ menu }) => {
  await menu.start({ settings: searchBar, options: [{ label: 5 }, { label: 'five' }] });
  await menu.page.keyboard.type('5');
  expect({ errors: await errors(menu), levels: (await menu.state()).levels }).toEqual(
    menu.both({ errors: 1, levels: ['5|five'] }, { errors: 0, levels: ['5'] }),
  );
});

/** Right-clicks the element and tells whether the browser's own menu was prevented. */
async function rightClick(menu: MenuPage, where: 'row' | 'input'): Promise<boolean> {
  const event = await menu.page.evaluateHandle(() => {
    const seen = { prevented: [] as boolean[] };
    window.addEventListener('contextmenu', (event) => setTimeout(() => seen.prevented.push(event.defaultPrevented)), true);
    return seen;
  });
  await (where === 'row' ? menu.row('Add') : menu.input).click({ button: 'right' });
  await expect.poll(async () => (await event.jsonValue()).prevented.length).toBe(1);
  return (await event.jsonValue()).prevented[0]!;
}

test('bug 19, right-clicking inside the menu shows the menu of the browser', async ({ menu }) => {
  await menu.start();
  expect(await rightClick(menu, 'row')).toBe(menu.both(false, true));
});

test('bug 19, the search box keeps the menu of the browser', async ({ menu }) => {
  await menu.start({ settings: searchBar });
  expect(await rightClick(menu, 'input')).toBe(false);
});

test('bug 20, a level opens under a resting mouse', async ({ menu, target }) => {
  const options = nested().slice(0, 2);
  options[1]!.submenu![1]!.submenu = [{ label: 'Deep' }];
  await menu.start({ options });
  const x = (await menu.box(0)).right + 30;
  await menu.page.mouse.move(x, 166); // where Sub two will appear
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await menu.page.keyboard.press(key);
  await menu.page.waitForTimeout(700);
  expect(await levelCount(menu)).toBe(menu.both(3, 2));
  if (target !== 'old') {
    await menu.page.mouse.move(x + 3, 166);
    expect(await levelCount(menu)).toBe(3);
  }
});

test('bug 20, a tall menu opens under the mouse', async ({ menu }) => {
  await menu.start({ options: rows(60) });
  await menu.page.waitForTimeout(500);
  const before = await active(menu);
  await menu.page.keyboard.press('ArrowDown');
  expect([before, await active(menu)]).toEqual(menu.both(['Row 2', 'Row 3'], ['', 'Row 0']));
});

test('bug 20, a tall menu opens with a submenu row under the mouse', async ({ menu, target }) => {
  const options = rows(60);
  options[2]!.submenu = [{ label: 'inside' }];
  await menu.start({ options });
  await menu.page.waitForTimeout(500);
  expect(await levelCount(menu)).toBe(menu.both(2, 1));
  if (target !== 'old') {
    await menu.page.mouse.move(123, 80);
    expect(await levelCount(menu)).toBe(2);
  }
});

test('bug 20, a search result comes under the mouse', async ({ menu }) => {
  await menu.start({ settings: searchBar, options: fruit() });
  await menu.row('Group').hover();
  const row = (await menu.row('Group').boundingBox())!;
  const [x, y] = [row.x + row.width / 2, row.y + row.height / 2];
  await menu.page.keyboard.type('apple');
  await menu.page.waitForTimeout(500);
  const before = await active(menu);
  await menu.page.mouse.move(x + 3, y);
  await menu.page.waitForTimeout(200);
  expect([before, await active(menu)]).toEqual(menu.both(['', ''], ['Apple deep', 'apple in group']));
});

withBothStylesheets('bug 21, a menu with minWidth runs out of the window', async (menu, look) => {
  await menu.start({ ...look, settings: { minWidth: 300 }, at: [700, 80] });
  expect((await menu.box(0)).x).toBe(menu.both(700, 400));
});
