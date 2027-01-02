// This file is never run. `npm run check` fails if the types reject something that should work, or the other way
// round.
import type { SuperCm } from '../src/compat';
import { ContextMenu, type ContextMenuOptions, type MenuItem, type MenuOption, type MenuSeparator } from '../src/supercontextmenu';

/** Data of a page. Some of its names also exist in a menu, but mean something else. */
interface User {
  id: number;
  name: string;
  disabled: string;
}
interface File {
  path: string;
}

export function useContextMenu(): void {
  const separator: MenuSeparator = { separator: true, id: 'line' };
  const menu = new ContextMenu({
    search: true,
    items: [
      { id: 'a', label: 'A', icon: 'fa fa-plus', action: (item, menu) => menu.update(item, { label: `${item.label}!` }) },
      separator,
      { label: null, disabled: true, separator: false },
      { label: 'More', items: [{ label: 'Inside' }, { separator: true }] },
    ],
  });
  menu.add([{ label: 'B' }, { separator: true }], { before: 'a' });
  menu.add({ label: 'C' }, { into: menu.items[0]! });
  menu.update('a', { label: undefined, items: undefined });
  menu.update('a', { separator: true });
  menu.setItems(menu.items);

  // @ts-expect-error A label is text.
  menu.add({ label: {} });
  // @ts-expect-error A place is either before or into something.
  menu.add({ label: 'A' }, { after: 'x' });
  // @ts-expect-error A separator has no label.
  menu.add({ separator: true, label: 'x' });
  // @ts-expect-error A separator has no submenu.
  menu.add({ separator: true, items: [] });
  const line = { separator: true as const, label: 'x' };
  // @ts-expect-error The same holds for a separator that was made earlier.
  menu.add(line);
  // @ts-expect-error The items are for reading only, because a change here would skip the checks of `update`.
  menu.items[0]!.id = 'b';
  // @ts-expect-error This is a typing mistake.
  new ContextMenu({ items: [{ lable: 'x' }] });
  // @ts-expect-error So is this, deeper down.
  new ContextMenu({ items: [{ label: 'More', items: [{ lable: 'x' }] }] });
  // @ts-expect-error Own properties belong into data.
  new ContextMenu({ items: [{ label: 'A', userId: 1 }] });
}

/** The type of the data comes from the items, at any depth. */
export function useGuessedData(users: readonly User[]): void {
  const menu = new ContextMenu({ items: users.map((user) => ({ label: user.name, data: user })) });
  menu.add({ label: 'A', data: users[0], action: (item) => item.data?.name.trim() });
  menu.update('x', { data: users[0] });
  // @ts-expect-error The data has to fit.
  menu.update('x', { data: 5 });
  // @ts-expect-error
  menu.setItems([{ label: 'A', data: 5 }]);
  // @ts-expect-error
  menu.remove({ label: 'A', data: 5 });
  // @ts-expect-error The menu that an action gets knows the type too.
  menu.add({ label: 'A', action: (_item, menu) => menu.update('x', { data: 5 }) });

  // Every item has all properties for reading, also if it is a separator.
  menu.items.find((item) => item.id === 'x')?.data?.name.trim();
  // @ts-expect-error A user has no path.
  menu.items[0]?.data?.path;

  // An action doesn't change which type TypeScript finds, even if it takes any item.
  const log = (item: MenuOption) => console.log(item.label);
  const shared = new ContextMenu({
    items: [{ label: 'A', data: users[0], action: (item) => item.data?.name.trim() }, { label: 'B', action: log }],
  });
  // @ts-expect-error
  shared.update('x', { data: 5 });
  new ContextMenu({
    items: users.map((user) => ({ label: user.name, data: user, action: (item, menu) => menu.update(item, { disabled: true }) })),
  });

  const deep = new ContextMenu({
    items: [
      { separator: true },
      { label: 'Share', items: [{ label: 'With', items: [{ label: 'A', data: { userId: 5 }, action: (item) => item.data?.userId.toFixed() }] }] },
    ],
  });
  // @ts-expect-error It has to fit in a submenu too.
  deep.add({ label: 'More', items: [{ label: 'B', data: { userId: 'five' } }] });
}

/** The type of the data can also be named, and then it holds for all submenus. */
export function useNamedData(user: User, file: File): void {
  const items: MenuItem<User>[] = [{ label: 'Share', items: [{ label: 'A', data: user }] }, { separator: true }];
  const options: ContextMenuOptions<User> = { items, autoClose: false };
  const menu = new ContextMenu(options);
  const log = (item: MenuOption<User>) => item.data?.name.trim();
  menu.add({ label: 'More', items: [{ label: 'B', action: log }] });
  // @ts-expect-error The data can be missing.
  menu.add({ label: 'B', action: (item) => item.data.name });
  // @ts-expect-error A file is not a user.
  new ContextMenu<User>({ items: [{ label: 'More', items: [{ label: 'A', data: file }] }] });

  const mixed = new ContextMenu<User | File>({
    items: [
      { label: 'Users', items: [{ label: 'A', data: user }] },
      { label: 'Files', items: [{ label: 'B', data: file, action: (item) => item.data && 'path' in item.data && item.data.path.trim() }] },
    ],
  });
  // @ts-expect-error This is neither a user nor a file.
  mixed.update('x', { data: 5 });
}

/** Code that doesn't care about the data takes menus and items of any kind. */
export function useWithoutData(userMenu: ContextMenu<User>, userItems: MenuItem<User>[], event: MouseEvent): void {
  const openAtMouse = (menu: ContextMenu) => menu.open(event);
  openAtMouse(userMenu);
  const searchable = (items: MenuItem[]) => new ContextMenu({ items, search: true });
  const menu: ContextMenu = searchable(userItems);
  const log = (item: MenuOption) => console.log(item.label);
  userMenu.add({ label: 'A', action: log });

  // @ts-expect-error The other way round, the data could be anything.
  const wrong: ContextMenu<User> = menu;
  // @ts-expect-error
  const other: ContextMenu<File> = userMenu;
}

interface Picture {
  draw(): string;
}

/** The type of the icons comes from the items, as for the data. */
export function useIcons(star: Picture, users: readonly User[]): void {
  const menu = new ContextMenu({
    items: [{ label: 'A', icon: star, data: users[0], action: (item) => item.icon?.draw() ?? item.data?.name.trim() }, { separator: true }],
    renderIcon: (element, icon) => {
      element.innerHTML = icon.draw();
      return () => element.remove();
    },
  });
  menu.add({ label: 'B', icon: star }, { before: 'x' });
  menu.update('x', { icon: undefined });
  menu.setItems(menu.items);
  menu.setOptions({ items: [{ icon: star }], search: true, autoClose: undefined, onOpen() {}, onClose: () => menu.close(), container: null });
  menu.setOptions({ container: () => document.querySelector('dialog') });
  // @ts-expect-error A text is no picture.
  menu.add({ label: 'B', icon: 'fa fa-plus' });
  // @ts-expect-error
  menu.update('x', { icon: 5 });
  // @ts-expect-error
  menu.setItems([{ label: 'B', items: [{ icon: 5 }] }]);
  // @ts-expect-error
  menu.setOptions({ items: [{ icon: 5 }] });
  // @ts-expect-error
  menu.add({ label: 'B' }, { before: { label: 'A', icon: 5 } });
  // @ts-expect-error Only a function can clean up.
  menu.setOptions({ renderIcon: (element, icon) => (element.textContent = icon.draw()) });

  const named = new ContextMenu<User, string | Picture>({ items: users.map((user) => ({ data: user, icon: user.id ? star : 'fa', action: (item) => item.data?.name })) });
  named.setOptions({ renderIcon: (element, icon) => void (typeof icon === 'string' ? (element.className += icon) : icon.draw()) });
  // @ts-expect-error
  new ContextMenu<User, Picture>({ items: [{ icon: 'fa' }] });

  // A menu with any icons fits where a plain one is expected, but not the other way round.
  const plain: ContextMenu = menu;
  const options: ContextMenuOptions = {} as ContextMenuOptions<User, Picture>;
  // @ts-expect-error
  const wrong: ContextMenu<User, Picture> = plain;
  // @ts-expect-error
  const other: ContextMenu<User | undefined, string> = menu;
}

/** What can be passed to open. */
export function useOpen(menu: ContextMenu, event: MouseEvent, element: Element): void {
  menu.open(event);
  menu.open({ pageX: 1, pageY: 2 });
  menu.open({ pageX: 1, pageY: 2, target: element });
  menu.open({ pageX: 1, pageY: 2, target: null });
  // @ts-expect-error
  menu.open({ target: element });
}

export function useSuperCm(superCm: SuperCm, users: User[], event: MouseEvent): void {
  superCm.createMenu([{ separator: true, label: 'Old code can do this', anything: 1 }], event);
  superCm.createMenu([{ label: 'A', userId: 1, action: (option) => option.userId.toFixed() }], event);
  superCm.addMenuOptions(0, users.map((user) => ({ label: user.name, user })));
  superCm.addMenuOption(0, { label: users[0]!.name }, 0);
  superCm.settings.maxHeight = '50vh';
  // @ts-expect-error There is no such setting.
  superCm.settings.searchbar = true;
}
