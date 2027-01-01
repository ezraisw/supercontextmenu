import { expect, test, type MenuPage } from '../menu-page';

/** Presses the keys one by one. After each, it notes how many levels are open and which row is highlighted. */
async function press(menu: MenuPage, ...keys: string[]): Promise<string[]> {
  const seen: string[] = [];
  for (const key of keys) {
    await menu.page.keyboard.press(key);
    const { levels, active } = await menu.state();
    seen.push(`${levels.length} ${active}`.trim());
  }
  return seen;
}

/** Notes for every key from now on whether the page sees its default action as prevented. */
async function watchKeys(menu: MenuPage): Promise<() => Promise<boolean[]>> {
  const seen = await menu.page.evaluateHandle(() => {
    const list: boolean[] = [];
    window.addEventListener('keydown', (event) => list.push(event.defaultPrevented));
    return list;
  });
  return () => seen.jsonValue();
}

test('the arrow keys go into a submenu and back', async ({ menu }) => {
  await menu.start();
  expect(await press(menu, 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft')).toEqual([
    '1 Add',
    '1 More',
    '2',
    '2 Sub one',
    '1 More',
  ]);
});

test('Up and Down skip unusable rows and wrap around', async ({ menu }) => {
  await menu.start();
  expect(await press(menu, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp')).toEqual([
    '1 Add',
    '1 More',
    '1 Last',
    '1 Add',
    '1 Last',
  ]);
});

test('without a highlight, the arrow keys start in the deepest level', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  expect(await press(menu, 'ArrowUp')).toEqual(['2 Sub two']);
});

test('the highlight can move in a level with an open submenu', async ({ menu }) => {
  await menu.start();
  for (const label of ['More', 'Sub one', 'More']) await menu.row(label).hover();
  expect(await press(menu, 'ArrowDown')).toEqual(['2 Last']);
  expect((await menu.state()).open).toBe('More');
});

test('Right on an open submenu and Left in the first menu change nothing', async ({ menu }) => {
  await menu.start();
  for (const label of ['More', 'Sub one', 'More']) await menu.row(label).hover();
  const prevented = await watchKeys(menu);
  expect(await press(menu, 'ArrowRight', 'ArrowLeft')).toEqual(['2 More', '2 More']);
  expect(await prevented()).toEqual([true, false]);
});

test('Left closes a submenu that the mouse opened', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  expect(await press(menu, 'ArrowLeft')).toEqual(['1 More']);
});

test('Enter clicks the highlighted row', async ({ menu }) => {
  await menu.start();
  await press(menu, 'ArrowDown', 'Enter');
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['Add']);
});

test('the page does not see the keys that the menu uses', async ({ menu }) => {
  await menu.start();
  const prevented = await watchKeys(menu);
  const keys: [string, boolean][] = [
    ['ArrowUp', true],
    ['ArrowDown', true], // to Add
    ['ArrowRight', false],
    ['ArrowLeft', false],
    ['ArrowDown', true], // to More
    ['ArrowRight', true], // opens the submenu, where nothing is highlighted
    ['ArrowRight', false],
    ['ArrowLeft', true], // back to More
    ['ArrowUp', true],
    ['Enter', true],
    ['Escape', false],
    ['ArrowDown', false], // the menu is closed
  ];
  await press(menu, ...keys.map(([key]) => key));
  expect(await prevented()).toEqual(keys.map(([, expected]) => expected));
});
