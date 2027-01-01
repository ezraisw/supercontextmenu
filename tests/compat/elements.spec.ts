import { expect, nested, test, type MenuPage } from '../menu-page';

/**
 * Writes the first menu as an indented tree of tag names, `type` attributes and classes. Classes that start
 * with `scm-` are left out, because the old code doesn't have them.
 */
const tree = (menu: MenuPage) =>
  menu.page.evaluate(() => {
    const write = (element: Element, depth: number): string[] => {
      const type = element.getAttribute('type');
      const classes = Array.from(element.classList).filter((name) => !name.startsWith('scm-'));
      const line = '  '.repeat(depth) + [element.tagName.toLowerCase() + (type ? `[${type}]` : ''), ...classes].join('.');
      return [line, ...Array.from(element.children).flatMap((child) => write(child, depth + 1))];
    };
    return write(document.querySelector('.context-menu')!, 0);
  });

const classes = (menu: MenuPage, label: string) =>
  menu.row(label).evaluate((row) => Array.from(row.classList).filter((name) => !name.startsWith('scm-')));

test('the elements of a menu', async ({ menu }) => {
  const options = nested();
  options[0]!.icon = 'fa  fa-plus';
  await menu.start({ options, settings: { searchBar: true } });
  expect(await tree(menu)).toEqual([
    'div.context-menu',
    '  div.context-menu-search',
    '    input[text]',
    '  div.context-menu-options',
    '    div.context-menu-option',
    '      i.option-icon.fa.fa-plus',
    '      span.option-text',
    '    div.context-menu-submenu',
    '      span.option-text',
    '    div.context-menu-separator',
    '      hr.option-separator',
    '    div.context-menu-disabled',
    '      span.option-text',
    '    div.context-menu-option',
    '      span.option-text',
  ]);
});

test('every level is a child of the body', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  await expect(menu.page.locator('body > .context-menu')).toHaveCount(2);
});

test('a disabled row with a submenu only counts as disabled', async ({ menu }) => {
  await menu.start({ options: [{ label: 'Off', disabled: true, submenu: [{ label: 'inside' }] }] });
  expect(await classes(menu, 'Off')).toEqual(['context-menu-disabled']);
});

test('the inline styles of a menu', async ({ menu }) => {
  await menu.start({ settings: { minWidth: 300 } });
  const names = await menu.page.locator('.context-menu').evaluate((element) => Array.from((element as HTMLElement).style).sort());
  expect(names).toEqual(['left', 'max-height', 'min-width', 'top', 'z-index']);
});

test('the classes of the parent row', async ({ menu }) => {
  await menu.start();
  await menu.row('More').hover();
  expect(await classes(menu, 'More')).toEqual(['context-menu-submenu', 'active-submenu']);
  await menu.row('Sub one').hover();
  expect(await classes(menu, 'More')).toEqual(['context-menu-submenu', 'active-submenu']);
  await menu.row('More').hover();
  expect((await classes(menu, 'More')).sort()).toEqual(['active', 'active-submenu', 'context-menu-submenu']);
});

test('what survives updateMenu', async ({ menu }) => {
  await menu.start({ settings: { searchBar: true } });
  const result = await menu.page.evaluate(() => {
    const find = () => ({
      menu: document.querySelector('.context-menu')!,
      input: document.querySelector('.context-menu-search input')!,
      row: document.querySelector('.context-menu-option')!,
    });
    const before = find();
    before.menu.classList.add('my-theme');
    before.row.classList.add('my-row');
    window.superCm.updateMenu();
    const after = find();
    return {
      sameMenu: after.menu === before.menu,
      sameInput: after.input === before.input,
      sameRow: after.row === before.row,
      menuKeepsClass: after.menu.classList.contains('my-theme'),
      rowKeepsClass: after.row.classList.contains('my-row'),
    };
  });
  expect(result).toEqual({ sameMenu: true, sameInput: true, sameRow: true, menuKeepsClass: true, rowKeepsClass: false });
});

test('search finds a separator by its label', async ({ menu }) => {
  await menu.start({ options: [{ label: 'Pear' }, { separator: true, label: 'Apple sep' }], settings: { searchBar: true } });
  await menu.page.keyboard.type('apple');
  expect((await menu.state()).levels).toEqual(['-']);
  await expect(menu.rows(0)).toHaveClass(/(^| )context-menu-separator( |$)/);
});
