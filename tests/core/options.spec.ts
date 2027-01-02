import { expect, test } from '../menu-page';

test.beforeEach(({ menu }) => menu.start({ at: null }));

test('setOptions changes autoClose, onOpen and onClose for the next time they are needed', async ({ menu }) => {
  await menu.page.evaluate(() => {
    const say = (label: string) => () => void window.log.push({ label, levels: 0 });
    window.menu = new window.ContextMenu({ items: [{ label: 'Run', action: say('action') }], onOpen: say('old open'), onClose: say('old close') });
    window.menu.open({ pageX: 50, pageY: 50 });
    window.menu.setOptions({ autoClose: false, onOpen: say('new open'), onClose: say('new close') });
  });
  await menu.row('Run').click();
  expect(await menu.isOpen()).toBe(true);
  await menu.page.evaluate(() => {
    window.menu.close();
    window.menu.open({ pageX: 50, pageY: 50 });
  });
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['old open', 'action', 'new close', 'new open']);
});

test('an option that is undefined gets its default, and one that is not named stays', async ({ menu }) => {
  await menu.page.evaluate(() => {
    window.menu = new window.ContextMenu({ search: true, autoClose: false, items: [{ label: 'Run', action: () => {} }] });
    window.menu.setOptions({ autoClose: undefined });
    window.menu.open({ pageX: 50, pageY: 50 });
  });
  await expect(menu.input).toBeVisible();
  await menu.row('Run').click();
  expect(await menu.isOpen()).toBe(false);
  await menu.page.evaluate(() => {
    window.menu.setOptions({ items: undefined, search: undefined });
    window.menu.open({ pageX: 50, pageY: 50 });
  });
  await expect(menu.input).toHaveCount(0);
  expect((await menu.state()).levels).toEqual(['< Empty >']);
});

test('setOptions does not change the object that the menu was made with', async ({ menu }) => {
  const options = await menu.page.evaluate(() => {
    const options = { autoClose: false, search: false };
    new window.ContextMenu(options).setOptions({ autoClose: true });
    return options;
  });
  expect(options).toEqual({ autoClose: false, search: false });
});

test('items in setOptions work as in setItems', async ({ menu }) => {
  await menu.page.evaluate(() => {
    const items = (label: string) => [{ id: 'more', label: 'More', items: [{ label }] }];
    window.menu = new window.ContextMenu({ items: items('Old') });
    window.menu.open({ pageX: 50, pageY: 50 });
    (window as any).items = items;
  });
  await menu.row('More').hover();
  await menu.page.evaluate(() => window.menu.setOptions({ items: (window as any).items('New') }));
  expect((await menu.state()).levels).toEqual(['More', 'New']);
});

test('if the items of setOptions are wrong, nothing changes', async ({ menu }) => {
  const result = await menu.page.evaluate(() => {
    const menu = new window.ContextMenu({ items: [{ id: 'a', label: 'A' }] });
    let message = 'no error';
    try {
      menu.setOptions({ search: true, items: [{ id: 'same' }, { id: 'same' }] });
    } catch (error) {
      message = (error as Error).message;
    }
    menu.open({ pageX: 50, pageY: 50 });
    return { message, ids: menu.items.map((item) => item.id), search: !!document.querySelector('.scm-search') };
  });
  expect(result).toEqual({ message: expect.stringContaining('same'), ids: ['a'], search: false });
});

test('search in setOptions shows when the menu opens the next time', async ({ menu }) => {
  await menu.page.evaluate(() => {
    window.menu = new window.ContextMenu({ items: [{ label: 'A' }] });
    window.menu.open({ pageX: 50, pageY: 50 });
    window.menu.setOptions({ search: { placeholder: 'Find...' } });
  });
  await expect(menu.input).toHaveCount(0);
  await menu.page.evaluate(() => window.menu.open({ pageX: 50, pageY: 50 }));
  await expect(menu.input).toHaveAttribute('placeholder', 'Find...');
});

test('another renderIcon draws only the icons that come later', async ({ menu }) => {
  const icons = await menu.page.evaluate(() => {
    const menu = new window.ContextMenu({
      items: [{ id: 'a', label: 'A', icon: 1 }, { id: 'b', label: 'B', icon: 1 }],
      renderIcon: (element, icon) => element.append(`old ${icon}`),
    });
    menu.open({ pageX: 50, pageY: 50 });
    menu.setOptions({ renderIcon: (element, icon) => element.append(`new ${icon}`) });
    menu.update('b', { icon: 2 });
    return Array.from(document.querySelectorAll('.scm-icon'), (icon) => icon.textContent);
  });
  expect(icons).toEqual(['old 1', 'new 2']);
});

test('the icons follow when renderIcon comes or goes', async ({ menu }) => {
  const result = await menu.page.evaluate(() => {
    const icon = () => document.querySelector('.scm-icon')!;
    const menu = new window.ContextMenu({ items: [{ label: 'A', icon: 'fa fa-star' }] });
    menu.open({ pageX: 50, pageY: 50 });
    const before = icon().className;
    menu.setOptions({ renderIcon: (element) => element.append('drawn') });
    const during = { text: icon().textContent, isStar: icon().classList.contains('fa-star') };
    menu.setOptions({ renderIcon: undefined });
    return { same: icon().className === before, text: icon().textContent, during };
  });
  expect(result).toEqual({ same: true, text: '', during: { text: 'drawn', isStar: false } });
});
