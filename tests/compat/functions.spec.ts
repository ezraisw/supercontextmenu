import { expect, LONG_LABEL, rows, test, type MenuPage } from '../menu-page';

/** Runs code in the page, where `superCm` and the caller's own `options` are globals. */
const run = <T>(menu: MenuPage, code: () => T) => menu.page.evaluate(code);
const levels = async (menu: MenuPage) => (await menu.state()).levels;
const callerLabels = (menu: MenuPage) => run(menu, () => window.options.map((option) => option.label ?? '-').join('|'));

test('createMenu uses the array it gets', async ({ menu }) => {
  await menu.start({ settings: { searchBar: true } });
  expect(await run(menu, () => window.superCm.getMenuOptions(0) === window.options)).toBe(true);
  await menu.page.keyboard.type('last');
  expect(await levels(menu)).toEqual(['Last']);
  expect(await run(menu, () => window.superCm.getMenuOptions(0) === window.options)).toBe(true);
});

test('an edit shows after updateMenu', async ({ menu }) => {
  await menu.start();
  await run(menu, () => window.superCm.setMenuOption(0, 0, { label: 'Changed' }));
  expect(await levels(menu)).toEqual(['Add|More|-|Off|Last']);
  await run(menu, () => window.superCm.updateMenu());
  expect(await levels(menu)).toEqual(['Changed|More|-|Off|Last']);
});

test('an option can be changed directly', async ({ menu }) => {
  await menu.start();
  await run(menu, () => {
    window.options[0].label = 'X';
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['X|More|-|Off|Last']);
});

test('a submenu is read when it opens', async ({ menu }) => {
  await menu.start();
  await run(menu, () => (window.options[1].submenu = [{ label: 'New sub' }]));
  await menu.row('More').hover();
  expect((await levels(menu))[1]).toBe('New sub');
});

test('addMenuOption adds to the array of the caller', async ({ menu }) => {
  await menu.start();
  await run(menu, () => {
    window.superCm.addMenuOption(0, { label: 'First' }, 0);
    window.superCm.addMenuOption(0, { label: 'End' });
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['First|Add|More|-|Off|Last|End']);
  expect(await callerLabels(menu)).toBe('First|Add|More|-|Off|Last|End');
});

test('addMenuOptions with a position adds to the array of the caller', async ({ menu }) => {
  await menu.start();
  await run(menu, () => {
    window.superCm.addMenuOptions(0, [{ label: 'One' }, { label: 'Two' }], 1);
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['Add|One|Two|More|-|Off|Last']);
  expect(await callerLabels(menu)).toBe('Add|One|Two|More|-|Off|Last');
});

test('addMenuOptions without a position leaves the array of the caller alone', async ({ menu }) => {
  await menu.start();
  await run(menu, () => {
    window.superCm.addMenuOptions(0, [{ label: 'One' }, { label: 'Two' }]);
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['Add|More|-|Off|Last|One|Two']);
  expect(await callerLabels(menu)).toBe('Add|More|-|Off|Last');
});

test('deleteMenuOption removes from the array of the caller', async ({ menu }) => {
  await menu.start();
  await run(menu, () => {
    window.superCm.deleteMenuOption(0, 0);
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['More|-|Off|Last']);
  expect(await callerLabels(menu)).toBe('More|-|Off|Last');
});

test('replacing the options of an open submenu does not change its parent option', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await run(menu, () => {
    window.superCm.setMenuOptions(1, [{ label: 'Replaced' }]);
    window.superCm.updateMenu();
  });
  expect((await levels(menu))[1]).toBe('Replaced');
  await menu.row('Add').hover();
  await menu.row('More').hover();
  expect((await levels(menu))[1]).toBe('Sub one|Sub two');
});

test('updateMenuIndex redraws one level only', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await run(menu, () => {
    window.superCm.setMenuOption(0, 0, { label: 'Changed' });
    window.superCm.setMenuOption(1, 0, { label: 'Changed too' });
    window.superCm.updateMenuIndex(1);
  });
  expect(await levels(menu)).toEqual(['Add|More|-|Off|Last', 'Changed too|Sub two']);
});

test('updateMenu(true, false) does not move the menu up', async ({ menu }) => {
  await menu.start({ options: rows(2), at: [120, 500] });
  await run(menu, () => {
    window.superCm.addMenuOptions(0, [{ label: 'c' }, { label: 'd' }, { label: 'e' }]);
    window.superCm.updateMenu(true, false);
  });
  expect(await levels(menu)).toEqual(['Row 0|Row 1|c|d|e']);
  expect((await menu.box(0)).y).toBe(500);
});

test('updateMenu(false, true) does not move the menu sideways', async ({ menu }) => {
  await menu.start({ options: rows(2), at: [700, 80] });
  await menu.page.evaluate((label) => {
    window.superCm.setMenuOption(0, 0, { label });
    window.superCm.updateMenu(false, true);
  }, LONG_LABEL);
  const box = await menu.box(0);
  expect(box.x).toBe(700);
  expect(box.right).toBeGreaterThan(900);
});

test('updateMenu keeps the scroll position', async ({ menu }) => {
  await menu.start({ options: rows(60) });
  await menu.list(0).evaluate((list) => (list.scrollTop = 300));
  await menu.page.waitForTimeout(100);
  await run(menu, () => window.superCm.updateMenu());
  expect(await menu.list(0).evaluate((list) => list.scrollTop)).toBe(300);
});

test('updateMenu keeps the search text and searches again', async ({ menu }) => {
  await menu.start({ settings: { searchBar: true } });
  await menu.page.keyboard.type('a');
  await run(menu, () => {
    window.superCm.addMenuOption(0, { label: 'Banana' });
    window.superCm.updateMenu();
  });
  expect(await levels(menu)).toEqual(['Add|Last|Banana']);
  await expect(menu.input).toHaveValue('a');
});

test('three functions can be called while nothing is open', async ({ menu }) => {
  await menu.start({ at: null });
  const open = await run(menu, () => {
    window.superCm.updateMenu();
    window.superCm.destroyMenu();
    return window.superCm.isOpen();
  });
  expect(open).toBe(false);
});

// What each function is called with, apart from the level.
const needsLevel = {
  updateMenuIndex: [],
  getMenuOptions: [],
  setMenuOption: [0, {}],
  setMenuOptions: [[]],
  addMenuOption: [{}],
  addMenuOptions: [[]],
  deleteMenuOption: [0],
};

for (const [name, rest] of Object.entries(needsLevel)) {
  test(`${name} throws for a level that is not open`, async ({ menu }) => {
    const throws = (level: number) =>
      menu.page.evaluate(
        ({ name, args }) => {
          try {
            window.superCm[name](...args);
            return false;
          } catch {
            return true;
          }
        },
        { name, args: [level, ...rest] },
      );

    await menu.start({ at: null });
    expect(await throws(0)).toBe(true);
    await menu.openAt(120, 80);
    expect(await throws(1)).toBe(true);
    expect(await throws(0)).toBe(false);
  });
}

/** Lets `Sub two` note what its action receives. */
const noteArguments = (menu: MenuPage) =>
  run(menu, () => {
    const option = window.options[1].submenu[1];
    option.action = function (this: unknown, ...args: unknown[]) {
      window.log.push({ label: `${this === option} ${args[0] === option} ${args[1]} ${args[2]}`, levels: args.length });
    };
  });

test('an action receives its option, the level and the position', async ({ menu }) => {
  await menu.start();
  await noteArguments(menu);
  await menu.row('More').hover();
  await menu.row('Sub two').click();
  expect(await menu.log()).toEqual([{ label: 'true true 1 1', levels: 3 }]);
});

test('after a search, an action receives the position in the results', async ({ menu }) => {
  await menu.start({ settings: { searchBar: true } });
  await noteArguments(menu);
  await menu.page.keyboard.type('sub two');
  await menu.row('Sub two').click();
  expect(await menu.log()).toEqual([{ label: 'true true 0 0', levels: 3 }]);
});

test('an action is read when its row is clicked', async ({ menu }) => {
  await menu.start();
  await run(menu, () => (window.options[0].action = () => window.log.push({ label: 'new action', levels: 0 })));
  await menu.row('Add').click();
  expect(await menu.log()).toEqual([{ label: 'new action', levels: 0 }]);
});
