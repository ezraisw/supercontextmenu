/** An item as the menu stores it. The types for users of the menu are stricter. */
export interface StoredItem {
  id?: string | null;
  label?: string | null;
  html?: boolean;
  icon?: unknown;
  action?: (item: any, menu: any) => void;
  items?: readonly StoredItem[];
  disabled?: boolean;
  separator?: boolean;
  [data: string]: any;
}

type Target = string | StoredItem;
type Place = { before: Target } | { into: Target };

/** Copies items and their submenus. The `data` of an item is shared with the copy. */
function copyItems(items: readonly StoredItem[]): StoredItem[] {
  return items.map((item) => (Array.isArray(item.items) ? { ...item, items: copyItems(item.items) } : { ...item }));
}

/** All items, including those of submenus. */
function* allItems(items: unknown): Generator<StoredItem> {
  if (!Array.isArray(items)) return;
  for (const item of items as StoredItem[]) {
    yield item;
    yield* allItems(item.items);
  }
}

/** Throws if an id is used twice, or is one of those already taken. */
function checkIds(items: readonly StoredItem[], taken: Iterable<StoredItem['id']> = []): void {
  const ids = new Set(taken);
  for (const { id } of allItems(items)) {
    if (id == null) continue;
    if (ids.has(id)) throw new Error(`Duplicate id "${id}"`);
    ids.add(id);
  }
}

interface Found {
  item: StoredItem;
  /** The array that contains the item, and where. */
  siblings: StoredItem[];
  index: number;
}

/** The menu's own copy of its items. Every method checks first, so if it throws, nothing has changed. */
export class ItemTree {
  readonly items: StoredItem[];

  constructor(items: readonly StoredItem[]) {
    this.items = copyItems(items);
    checkIds(this.items);
  }

  update(target: Target, changes: StoredItem): void {
    const { item } = this.#find(target);
    if ('id' in changes && changes.id !== item.id) throw new Error("The id of an item can't be changed");
    const [copy] = copyItems([changes]) as [StoredItem];
    if (Array.isArray(copy.items)) {
      const replaced = new Set(allItems(item.items));
      checkIds(copy.items, this.#ids((other) => !replaced.has(other)));
    }

    for (const [name, value] of Object.entries(copy)) {
      if (value === undefined) delete item[name];
      else item[name] = value;
    }
  }

  add(items: StoredItem | readonly StoredItem[], place?: Place): void {
    const copies = copyItems(Array.isArray(items) ? items : [items as StoredItem]);
    const before = place && 'before' in place ? this.#find(place.before) : null;
    const into = place && 'into' in place ? this.#find(place.into).item : null;
    checkIds(copies, this.#ids());

    if (before) before.siblings.splice(before.index, 0, ...copies);
    else if (into) into.items = [...(into.items ?? []), ...copies];
    else this.items.push(...copies);
  }

  remove(target: Target): void {
    const { siblings, index } = this.#find(target);
    siblings.splice(index, 1);
  }

  #ids(include: (item: StoredItem) => boolean = () => true): StoredItem['id'][] {
    return Array.from(allItems(this.items)).filter(include).map((item) => item.id);
  }

  #find(target: Target): Found {
    const search = (siblings: StoredItem[]): Found | null => {
      for (const [index, item] of siblings.entries()) {
        if (item === target || (typeof target === 'string' && item.id === target)) return { item, siblings, index };
        // The items of the caller are readonly. These arrays are copies, so they may change.
        const below = Array.isArray(item.items) ? search(item.items as StoredItem[]) : null;
        if (below) return below;
      }
      return null;
    };
    const found = search(this.items);
    if (found) return found;
    throw new Error(typeof target === 'string' ? `No item with id "${target}"` : 'This item is not in the menu');
  }
}
