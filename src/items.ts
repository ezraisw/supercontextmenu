import type { MenuItem, MenuPlace, MenuTarget } from './supercontextmenu';

/** Copies items and their submenus. Other data of the user is shared with the copy. */
function copyItems(items: readonly MenuItem[]): MenuItem[] {
  return items.map((item) => (Array.isArray(item.items) ? { ...item, items: copyItems(item.items) } : { ...item }));
}

/** All items, including those of submenus. */
function* allItems(items: unknown): Generator<MenuItem> {
  if (!Array.isArray(items)) return;
  for (const item of items as MenuItem[]) {
    yield item;
    yield* allItems(item.items);
  }
}

/** Throws if an id is used twice, or is one of those already taken. */
function checkIds(items: readonly MenuItem[], taken: Iterable<MenuItem['id']> = []): void {
  const ids = new Set(taken);
  for (const { id } of allItems(items)) {
    if (id == null) continue;
    if (ids.has(id)) throw new Error(`Duplicate id "${id}"`);
    ids.add(id);
  }
}

interface Found {
  item: MenuItem;
  /** The array that contains the item, and where. */
  siblings: MenuItem[];
  index: number;
}

/** The menu's own copy of its items. Every method checks first, so if it throws, nothing has changed. */
export class ItemTree {
  readonly items: MenuItem[];

  constructor(items: readonly MenuItem[]) {
    this.items = copyItems(items);
    checkIds(this.items);
  }

  update(target: MenuTarget, changes: Partial<MenuItem>): void {
    const { item } = this.#find(target);
    if ('id' in changes && changes.id !== item.id) throw new Error("The id of an item can't be changed");
    const [copy] = copyItems([changes]) as [MenuItem];
    if (Array.isArray(copy.items)) {
      const replaced = new Set(allItems(item.items));
      checkIds(copy.items, this.#ids((other) => !replaced.has(other)));
    }

    for (const [name, value] of Object.entries(copy)) {
      if (value === undefined) delete item[name];
      else item[name] = value;
    }
  }

  add(items: MenuItem | readonly MenuItem[], place?: MenuPlace): void {
    const copies = copyItems(Array.isArray(items) ? items : [items as MenuItem]);
    const before = place && 'before' in place ? this.#find(place.before) : null;
    const into = place && 'into' in place ? this.#find(place.into).item : null;
    checkIds(copies, this.#ids());

    if (before) before.siblings.splice(before.index, 0, ...copies);
    else if (into) into.items = [...(into.items ?? []), ...copies];
    else this.items.push(...copies);
  }

  remove(target: MenuTarget): void {
    const { siblings, index } = this.#find(target);
    siblings.splice(index, 1);
  }

  #ids(include: (item: MenuItem) => boolean = () => true): MenuItem['id'][] {
    return Array.from(allItems(this.items)).filter(include).map((item) => item.id);
  }

  #find(target: MenuTarget): Found {
    const search = (siblings: MenuItem[]): Found | null => {
      for (const [index, item] of siblings.entries()) {
        if (item === target || (typeof target === 'string' && item.id === target)) return { item, siblings, index };
        // The type is readonly for users of the menu. These arrays are copies, so they may change.
        const below = Array.isArray(item.items) ? search(item.items as MenuItem[]) : null;
        if (below) return below;
      }
      return null;
    };
    const found = search(this.items);
    if (found) return found;
    throw new Error(typeof target === 'string' ? `No item with id "${target}"` : 'This item is not in the menu');
  }
}
