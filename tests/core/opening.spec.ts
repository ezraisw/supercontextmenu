import type { MenuOption } from '../../src/supercontextmenu';
import { expect, nested, rows, test } from '../menu-page';

test('a menu without options is empty', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.evaluate(() => new window.ContextMenu().open({ pageX: 50, pageY: 60 }));
  expect((await menu.state()).levels).toEqual(['< Empty >']);
  expect(await menu.box(0)).toMatchObject({ x: 50, y: 60 });
});

test('opening a menu closes the other one', async ({ menu }) => {
  await menu.start({ at: null });
  const open = await menu.page.evaluate(() => {
    const first = new window.ContextMenu({ items: [{ label: 'First' }] });
    const second = new window.ContextMenu({ items: [{ label: 'Second' }] });
    first.open({ pageX: 50, pageY: 60 });
    second.open({ pageX: 50, pageY: 60 });
    return [first.isOpen, second.isOpen];
  });
  expect(open).toEqual([false, true]);
  expect((await menu.state()).levels).toEqual(['Second']);
});

test('the items of the caller stay as they are', async ({ menu }) => {
  await menu.start({ at: null });
  const result = await menu.page.evaluate(() => {
    const data = { user: 1 };
    const items = [{ id: 'a', label: 'A', data, items: [{ id: 'b', label: 'B' }] }];
    const before = JSON.stringify(items);
    const menu = new window.ContextMenu({ items });
    menu.open({ pageX: 50, pageY: 60 });
    const copy = menu.items[0] as MenuOption;
    return {
      unchanged: JSON.stringify(items) === before,
      copiesItem: copy !== items[0],
      copiesSubmenu: copy.items !== items[0]!.items && copy.items![0] !== items[0]!.items[0],
      sharesData: copy.data === data,
    };
  });
  expect(result).toEqual({ unchanged: true, copiesItem: true, copiesSubmenu: true, sharesData: true });
});

test('an id can be used only once, also in submenus', async ({ menu }) => {
  await menu.start({ at: null });
  const message = await menu.page.evaluate(() => {
    try {
      new window.ContextMenu({ items: [{ id: 'same' }, { id: 'other', items: [{ id: 'same' }] }] });
      return 'no error';
    } catch (error) {
      return (error as Error).message;
    }
  });
  expect(message).toBe('Duplicate id "same"');
});

test('labels are text, unless an item asks for HTML', async ({ menu }) => {
  await menu.start({ options: [{ label: '<b>Text</b>' }, { label: '<b>Bold</b>', html: true }] });
  expect((await menu.state()).levels).toEqual(['<b>Text</b>|Bold']);
  await expect(menu.list(0).locator('b')).toHaveCount(1);
});

test('a separator ignores its other properties', async ({ menu }) => {
  await menu.start({ options: [{ separator: true, label: 'x', icon: 'fa', submenu: [{ label: 'y' }] }] });
  expect((await menu.state()).levels).toEqual(['-']);
  await expect(menu.rows(0)).toHaveClass('scm-separator');
  await expect(menu.rows(0).locator('i, span')).toHaveCount(0);
});

for (const css of ['', 'hr{margin:20px 0}']) {
  test(`a separator takes little space on a page with the CSS "${css}"`, async ({ menu }) => {
    await menu.start({ css });
    expect((await menu.rows(0).nth(2).boundingBox())!.height).toBe(10);
  });
}

test('menus have roles and states for screen readers', async ({ menu }) => {
  await menu.start();
  await expect(menu.list(0)).toHaveRole('menu');
  const attributes = await menu.rows(0).evaluateAll((elements) =>
    elements.map((element) => ['role', 'aria-disabled', 'aria-haspopup', 'aria-expanded'].map((name) => element.getAttribute(name))),
  );
  expect(attributes).toEqual([
    ['menuitem', null, null, null],
    ['menuitem', null, 'menu', 'false'],
    ['separator', null, null, null],
    ['menuitem', 'true', null, null],
    ['menuitem', null, null, null],
  ]);
});

test('CSS variables change the look', async ({ menu }) => {
  const variables = {
    '--scm-text': 'rgb(1, 1, 1)',
    '--scm-highlight': 'rgb(2, 2, 2)',
    '--scm-background': 'rgb(3, 3, 3)',
    '--scm-highlight-background': 'rgb(4, 4, 4)',
    '--scm-border': 'rgb(5, 5, 5)',
    '--scm-font-size': '20px',
    '--scm-min-width': '333px',
    '--scm-max-height': '99px',
    '--scm-z-index': '77',
  };
  const css = `:root{${Object.entries(variables).map(([name, value]) => `${name}:${value}`).join(';')}}`;
  await menu.start({ css, settings: { searchBar: true } });
  await menu.row('Last').evaluate((row) => row.classList.add('scm-active'));
  const look = await menu.page.locator('.scm-menu').evaluate((element) => {
    const style = (selector: string) => getComputedStyle(element.querySelector(selector)!);
    const own = getComputedStyle(element);
    return {
      text: [style('.scm-item').color, style('input').color],
      highlight: style('.scm-active').color,
      background: own.backgroundColor,
      highlightBackground: style('.scm-active').backgroundColor,
      border: [own.boxShadow.includes('rgb(5, 5, 5)'), style('.scm-search').borderBottomColor, style('hr').borderTopColor],
      fontSize: style('.scm-item').fontSize,
      sizes: [own.minWidth, own.maxHeight, own.zIndex],
    };
  });
  expect(look).toEqual({
    text: ['rgb(1, 1, 1)', 'rgb(1, 1, 1)'],
    highlight: 'rgb(2, 2, 2)',
    background: 'rgb(3, 3, 3)',
    highlightBackground: 'rgb(4, 4, 4)',
    border: [true, 'rgb(5, 5, 5)', 'rgb(5, 5, 5)'],
    fontSize: '20px',
    sizes: ['333px', '99px', '77'],
  });
});

test('without a maximum height, a menu still stays in the window', async ({ menu }) => {
  await menu.start({ css: ':root{--scm-max-height:none}', options: rows(60) });
  expect(await menu.box(0)).toMatchObject({ y: 0, height: 600 });
});

test('after the page dropped an open menu, its keys belong to the page again', async ({ menu }) => {
  await menu.start();
  const prevented = await menu.page.evaluate(() => {
    document.body.innerHTML = '';
    const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
});

test('destroy leaves nothing on the page', async ({ menu }) => {
  await menu.start({ options: nested() });
  await menu.page.evaluate(() => window.menu.destroy());
  expect(await menu.isOpen()).toBe(false);
  await expect(menu.page.locator('[class*="scm-"]')).toHaveCount(0);
});
