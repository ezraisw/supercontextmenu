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

export function useSuperCm(superCm: SuperCm, users: User[], event: MouseEvent): void {
  superCm.createMenu([{ separator: true, label: 'Old code can do this', anything: 1 }], event);
  superCm.createMenu([{ label: 'A', userId: 1, action: (option) => option.userId.toFixed() }], event);
  superCm.addMenuOptions(0, users.map((user) => ({ label: user.name, user })));
  superCm.addMenuOption(0, { label: users[0]!.name }, 0);
  superCm.settings.maxHeight = '50vh';
  // @ts-expect-error There is no such setting.
  superCm.settings.searchbar = true;
}
