import { expect, test, type MenuPage, type Start } from '../menu-page';

const fields = ['start', 'next', 'other']
  .map((id, i) => `<input id="${id}" style="position:absolute;left:500px;top:${300 + i * 50}px">`)
  .join('');

/** Opens the menu by script while the field `start` has focus. A right-click would take the focus away first. */
async function open(menu: MenuPage, start: Start = {}): Promise<void> {
  await menu.start({ ...start, body: fields, at: null });
  await menu.page.focus('#start');
  await openAgain(menu);
}
const openAgain = (menu: MenuPage) => menu.page.evaluate(() => window.openMenu(window.options, { pageX: 120, pageY: 80 }));
const press = async (menu: MenuPage, ...keys: string[]) => {
  for (const key of keys) await menu.page.keyboard.press(key);
};

/** Where the focus is. Lists of the menu are called `level 0`, `level 1` and so on. */
const focus = (menu: MenuPage) =>
  menu.page.evaluate(() => {
    const element = document.activeElement!;
    const level = Array.from(document.querySelectorAll('.scm-list')).indexOf(element);
    return level === -1 ? element.id || element.getAttribute('placeholder') || element.tagName : `level ${level}`;
  });

test('opening moves focus into the menu', async ({ menu }) => {
  await open(menu);
  expect(await focus(menu)).toBe('level 0');
  expect(await menu.list(0).evaluate((list) => getComputedStyle(list).outlineStyle)).toBe('none');
});

test('opening moves focus into the search box if there is one', async ({ menu }) => {
  await open(menu, { settings: { searchBar: true } });
  expect(await focus(menu)).toBe('Search...');
});

test('Right moves focus into the submenu, and Left moves it back', async ({ menu }) => {
  await open(menu);
  await press(menu, 'ArrowDown', 'ArrowDown', 'ArrowRight');
  expect(await focus(menu)).toBe('level 1');
  await press(menu, 'ArrowLeft');
  expect(await focus(menu)).toBe('level 0');
});

test('with a search box, Left moves focus back into it', async ({ menu }) => {
  await open(menu, { settings: { searchBar: true } });
  await press(menu, 'ArrowDown', 'ArrowDown', 'ArrowRight');
  expect(await focus(menu)).toBe('level 1');
  await press(menu, 'ArrowLeft');
  expect(await focus(menu)).toBe('Search...');
});

test('hovering does not move focus', async ({ menu }) => {
  await open(menu);
  await menu.row('More').hover();
  await menu.row('Sub one').hover();
  expect(await focus(menu)).toBe('level 0');
});

test('an arrow key moves focus to the level where it highlights a row', async ({ menu }) => {
  await open(menu);
  await menu.row('More').hover();
  await press(menu, 'ArrowDown');
  expect(await menu.state()).toMatchObject({ active: 'Sub one' });
  expect(await focus(menu)).toBe('level 1');
});

test('when a submenu with focus closes, its parent gets the focus', async ({ menu }) => {
  await open(menu);
  await press(menu, 'ArrowDown', 'ArrowDown', 'ArrowRight');
  await menu.row('Add').hover();
  expect((await menu.state()).levels).toHaveLength(1);
  expect(await focus(menu)).toBe('level 0');
});

test('pressing a row does not take focus away', async ({ menu }) => {
  await open(menu);
  await menu.row('Add').click();
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['Add']);
  expect(await focus(menu)).toBe('level 0');
});

test('Escape gives focus back', async ({ menu }) => {
  await open(menu);
  await press(menu, 'Escape');
  expect(await menu.isOpen()).toBe(false);
  expect(await focus(menu)).toBe('start');
});

test('giving focus back does not scroll the page', async ({ menu }) => {
  await menu.start({ body: fields, css: 'body{height:3000px}', at: null });
  // After a normal focus, Firefox can still scroll to the field a moment later. The menu opens only after the
  // scroll event has arrived, because that event would close it.
  await menu.page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        document.getElementById('start')!.focus({ preventScroll: true });
        window.addEventListener('scroll', () => resolve(), { once: true });
        window.scrollTo(0, 1500);
      }),
  );
  await menu.page.evaluate(() => window.openMenu(window.options, { pageX: 120, pageY: 1580 }));
  await menu.page.waitForTimeout(200);
  expect(await menu.isOpen()).toBe(true);
  await press(menu, 'Escape');
  expect(await focus(menu)).toBe('start');
  expect(await menu.page.evaluate(() => scrollY)).toBe(1500);
});

test('pressing something on the page gives it the focus', async ({ menu }) => {
  await open(menu);
  await menu.page.locator('#other').click();
  expect(await menu.isOpen()).toBe(false);
  expect(await focus(menu)).toBe('other');
});

test('Tab closes the menu and goes on from where the focus was', async ({ menu }) => {
  await open(menu);
  await press(menu, 'Tab');
  expect(await menu.isOpen()).toBe(false);
  expect(await focus(menu)).toBe('next');
});

test('autoClose closes the menu and gives focus back before the action runs', async ({ menu }) => {
  await menu.start({ body: fields, at: null, settings: { autoClose: true } });
  await menu.page.evaluate(() => {
    window.options[0].action = () => window.log.push({ label: `${window.menu.isOpen} ${document.activeElement!.id}`, levels: 0 });
  });
  await menu.page.focus('#start');
  await openAgain(menu);
  await menu.row('Add').click();
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['false start']);
});

test('an action can move the focus', async ({ menu }) => {
  await menu.start({ body: fields, at: null, settings: { autoClose: true } });
  await menu.page.evaluate(() => (window.options[0].action = () => document.getElementById('other')!.focus()));
  await menu.page.focus('#start');
  await openAgain(menu);
  await menu.row('Add').click();
  expect(await focus(menu)).toBe('other');
});

test('closing leaves the focus alone if the page moved it', async ({ menu }) => {
  await open(menu);
  await menu.page.focus('#other');
  await press(menu, 'Escape');
  expect(await menu.isOpen()).toBe(false);
  expect(await focus(menu)).toBe('other');
});

test('Left still closes the submenu with focus after the mouse left it', async ({ menu }) => {
  await open(menu);
  await press(menu, 'ArrowDown', 'ArrowDown', 'ArrowRight');
  await menu.row('Sub one').hover();
  await menu.page.mouse.move(700, 500);
  expect((await menu.state()).active).toBe('');
  await press(menu, 'ArrowLeft');
  const state = await menu.state();
  expect(state.active).toBe('More');
  expect(state.levels).toHaveLength(1);
});

test('the element with focus names the highlighted row', async ({ menu }) => {
  await open(menu);
  const named = () =>
    menu.page.evaluate(() => {
      const id = document.activeElement!.getAttribute('aria-activedescendant');
      return id === null ? null : document.getElementById(id)!.textContent;
    });
  expect(await named()).toBe(null);
  await press(menu, 'ArrowDown');
  expect(await named()).toBe('Add');
  await press(menu, 'ArrowDown', 'ArrowRight');
  expect(await named()).toBe(null);
  await press(menu, 'ArrowDown');
  expect(await named()).toBe('Sub one');
  await menu.page.mouse.move(700, 500);
  await menu.page.evaluate(() => window.menu.remove(window.menu.items[1]!));
  expect(await named()).toBe(null);
});

test('the search box names its list and the highlighted row', async ({ menu }) => {
  await open(menu, { settings: { searchBar: true } });
  await expect(menu.input).toHaveAccessibleName('Search...');
  const named = (attribute: string) =>
    menu.input.evaluate((input, attribute) => document.getElementById(input.getAttribute(attribute) ?? '')?.textContent, attribute);
  expect(await named('aria-controls')).toBe('AddMoreOffLast');
  await menu.page.keyboard.type('last');
  expect(await named('aria-activedescendant')).toBe('Last');
});

test('a row says whether its submenu is open', async ({ menu }) => {
  await open(menu);
  await expect(menu.row('More')).toHaveAttribute('aria-expanded', 'false');
  await menu.row('More').hover();
  await expect(menu.row('More')).toHaveAttribute('aria-expanded', 'true');
  await menu.row('Add').hover();
  await expect(menu.row('More')).toHaveAttribute('aria-expanded', 'false');
});
