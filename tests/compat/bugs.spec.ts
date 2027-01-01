import { expect, nested, rows, test, type MenuPage, type Start } from '../menu-page';

// The bugs that need the functions or settings of superCm. See the comment in tests/shared/bugs.spec.ts.

const levelCount = async (menu: MenuPage) => (await menu.state()).levels.length;
const update = (menu: MenuPage) => menu.page.evaluate(() => window.superCm.updateMenu());

function withBothStylesheets(name: string, run: (menu: MenuPage, look: Pick<Start, 'oldStylesheet'>) => Promise<void>) {
  test(name, ({ menu }) => run(menu, {}));
  test(`${name}, with the old stylesheet`, async ({ menu, target }) => {
    test.skip(target !== 'superCm', 'only the new superCm can have the other stylesheet');
    await run(menu, { oldStylesheet: true });
  });
}

test('bug 6, htmlLabels brings HTML back', async ({ menu, target }) => {
  test.skip(target === 'old', 'the old code has no such setting');
  await menu.start({ settings: { htmlLabels: true }, options: [{ label: '<b>Bold</b>' }] });
  await expect(menu.rows(0).locator('b')).toHaveText('Bold');
});

test('bug 9, updateMenu removes the highlight', async ({ menu }) => {
  await menu.start();
  await menu.row('Add').hover();
  await update(menu);
  expect((await menu.state()).active).toBe(menu.both('', 'Add'));
});

test('bug 9, updateMenu removes the mark of the open submenu', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await update(menu);
  expect((await menu.state()).open).toBe(menu.both('', 'More'));
});

test('bug 14, updateMenu throws if the row with the open submenu is gone', async ({ menu }) => {
  await menu.start({ options: nested().slice(0, 2) });
  await menu.row('More').hover();
  const threw = await menu.page.evaluate(() => {
    window.superCm.deleteMenuOption(0, 1);
    try {
      window.superCm.updateMenu();
      return false;
    } catch {
      return true;
    }
  });
  expect({ threw, levels: await levelCount(menu) }).toEqual(menu.both({ threw: true, levels: 2 }, { threw: false, levels: 1 }));
});

test('bug 15, an open submenu does not follow its row', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  // With the mouse on a row, the old code in WebKit can react to the edit before the result is read. See bug 20.
  await menu.page.mouse.move(700, 500);
  await menu.page.evaluate(() => {
    window.superCm.addMenuOption(0, { label: 'New' }, 0);
    window.superCm.updateMenu();
  });
  expect((await menu.box(1)).y).toBe(menu.both(112, 144));
});

test('bug 15, an open submenu stays beside another row', async ({ menu }) => {
  await menu.start({ options: [{ label: 'A', submenu: [{ label: 'of A' }] }, { label: 'B', submenu: [{ label: 'of B' }] }] });
  await menu.row('A').hover();
  await menu.page.mouse.move(700, 500);
  await menu.page.evaluate(() => {
    window.superCm.deleteMenuOption(0, 0);
    window.superCm.updateMenu();
  });
  expect((await menu.state()).levels).toEqual(menu.both(['B', 'of A'], ['B']));
});

withBothStylesheets('bug 17, a flipped menu that grows jumps away', async (menu, look) => {
  await menu.start({ ...look, at: [120, 590] });
  await menu.page.evaluate(() => {
    window.superCm.addMenuOption(0, { label: 'X' });
    window.superCm.updateMenu();
  });
  expect((await menu.box(0)).y).toBe(menu.both(248, 392));
});

withBothStylesheets('bug 17, a menu that grows past the bottom jumps away', async (menu, look) => {
  await menu.start({ ...look, options: rows(2), at: [100, 500] });
  await menu.page.evaluate(() => {
    window.superCm.addMenuOptions(0, [{ label: 'c' }, { label: 'd' }, { label: 'e' }]);
    window.superCm.updateMenu();
  });
  expect((await menu.box(0)).y).toBe(menu.both(400, 328));
});

test('bug 18, search looks at the HTML code of a label', async ({ menu }) => {
  await menu.start({ settings: { searchBar: true, htmlLabels: true }, options: [{ label: 'Tom &amp; Jerry' }] });
  await menu.page.keyboard.type('amp');
  expect((await menu.state()).levels).toEqual([menu.both('Tom & Jerry', '< Empty >')]);
});

test('bug 20, another row comes under the mouse after a redraw', async ({ menu }) => {
  await menu.start({ options: [{ label: 'Remove me' }, { label: 'More', submenu: [{ label: 'Sub one' }] }, { label: 'Last' }], at: [100, 80] });
  await menu.page.evaluate(() => {
    window.options[0].action = () => {
      window.superCm.deleteMenuOption(0, 0);
      window.superCm.updateMenu();
    };
    window.superCm.updateMenu();
  });
  await menu.page.mouse.click(130, 102);
  expect((await menu.state()).levels[0]).toBe('More|Last');
  await menu.page.waitForTimeout(500);
  const before = await levelCount(menu);
  await menu.page.mouse.move(134, 104);
  await menu.page.waitForTimeout(200);
  expect([before, await levelCount(menu)]).toEqual(menu.both([1, 1], [1, 2], [2, 2]));
});

test('bug 20, the same row stays under the mouse after a redraw', async ({ menu }) => {
  await menu.start({ options: [{ label: 'Both', submenu: [{ label: 'y' }] }, { label: 'Plain' }] });
  await menu.page.evaluate(() => {
    window.options[0].action = () => window.superCm.updateMenu();
    window.superCm.updateMenu();
  });
  await menu.row('Both').hover();
  await menu.row('Both').click();
  await menu.page.waitForTimeout(500);
  const before = await levelCount(menu);
  const row = (await menu.row('Both').boundingBox())!;
  await menu.page.mouse.move(row.x + row.width / 2 + 3, row.y + row.height / 2);
  await menu.page.waitForTimeout(200);
  expect([before, await levelCount(menu)]).toEqual(menu.both([1, 1], [1, 1], [2, 2]));
});

test('a menu that still fits does not move', async ({ menu }) => {
  await menu.start({ options: rows(5), at: [100, 500] });
  expect((await menu.box(0)).y).toBe(328);
  await menu.page.evaluate(() => {
    window.superCm.addMenuOption(0, { label: 'X' });
    window.superCm.updateMenu();
  });
  expect(await menu.box(0)).toMatchObject({ y: 328, height: 204 });
});

test('a submenu stays open while the page rebuilds the whole menu', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.evaluate(() => {
    let count = 0;
    const build = () => [
      { label: 'Open' },
      {
        label: `View (${count})`,
        submenu: [
          {
            label: 'Bigger',
            action: () => {
              count++;
              window.superCm.setMenuOptions(0, build());
              window.superCm.updateMenu();
            },
          },
        ],
      },
    ];
    window.openMenu(build(), { pageX: 100, pageY: 80 });
  });
  await menu.row('View (0)').hover();
  await menu.row('Bigger').click();
  await menu.row('Bigger').click();
  expect((await menu.state()).levels).toEqual(['Open|View (2)', 'Bigger']);
});

test('one option can be in a menu twice', async ({ menu }) => {
  await menu.start({ options: rows(5) });
  await menu.page.evaluate(() => {
    const same = { label: 'Same', submenu: [{ label: 'inside' }] };
    window.superCm.setMenuOption(0, 0, same);
    window.superCm.setMenuOption(0, 4, same);
    window.superCm.updateMenu();
  });
  await menu.rows(0).nth(4).hover();
  await update(menu);
  expect((await menu.state()).levels).toEqual(['Same|Row 1|Row 2|Row 3|Same', 'inside']);
  expect((await menu.box(1)).y).toBe(208);
});
