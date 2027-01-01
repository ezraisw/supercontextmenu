// This file is never run. `npm run check` fails if the types reject something that should work, or the other way
// round.
import type { SuperCm } from '../src/compat';
import { ContextMenu } from '../src/supercontextmenu';

interface User {
  label: string | null;
  userId: number;
}

export function useContextMenu(users: readonly User[]): void {
  const menu = new ContextMenu({ items: users });
  menu.setItems(users);
  menu.add(users);
  menu.add(users[0]!, { before: 'x' });
  menu.update('x', { label: undefined, userId: 5 });
  menu.add({ label: 'A', action: (item, menu) => menu.update(item, { label: String(item.userId) }) });

  // @ts-expect-error A label is text.
  menu.add({ label: {} });
  // @ts-expect-error A place is either before or into something.
  menu.add({ label: 'A' }, { after: 'x' });
}

export function useSuperCm(superCm: SuperCm, users: User[], event: MouseEvent): void {
  superCm.createMenu(users, event);
  superCm.addMenuOptions(0, users);
  superCm.addMenuOption(0, users[0]!, 0);
  superCm.settings.maxHeight = '50vh';
  // @ts-expect-error There is no such setting.
  superCm.settings.searchbar = true;
}
