import type { MenuItem } from './supercontextmenu';

/** Copies items and their submenus. Other data of the user is shared with the copy. */
function copyItems(items: readonly MenuItem[]): MenuItem[] {
  return items.map((item) => (Array.isArray(item.items) ? { ...item, items: copyItems(item.items) } : { ...item }));
}

/** All items, including those of submenus. */
function* allItems(items: readonly MenuItem[]): Generator<MenuItem> {
  for (const item of items) {
    yield item;
    if (Array.isArray(item.items)) yield* allItems(item.items);
  }
}

function checkIds(items: readonly MenuItem[]): void {
  const ids = new Set<string>();
  for (const { id } of allItems(items)) {
    if (id === undefined) continue;
    if (ids.has(id)) throw new Error(`Duplicate id "${id}"`);
    ids.add(id);
  }
}

/** The menu's own copy of its items. */
export class ItemTree {
  readonly items: MenuItem[];

  constructor(items: readonly MenuItem[]) {
    this.items = copyItems(items);
    checkIds(this.items);
  }
}
