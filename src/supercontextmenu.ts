import { Engine } from './engine/engine';
import { visibleText } from './engine/search';
import type { Classes, Row } from './engine/types';
import { ItemTree, type StoredItem } from './items';

/** An item that can be clicked or opens a submenu. `Data` is the type of `data`, in this item and in its submenus. */
export interface MenuOption<Data = unknown> {
  /** A name for editing the item later. It must be unique in the menu, including its submenus. */
  id?: string | null;
  /** Plain text, unless `html` is `true`. */
  label?: string | null;
  /** Treats the label as HTML. Never use this with text from other people. */
  html?: boolean;
  /** CSS classes of an icon, such as `fa fa-plus`. */
  icon?: string;
  // This is a method, so that a `ContextMenu<User>` fits where a plain `ContextMenu` is expected. With a property, that
  // would depend on the order in which TypeScript checks the code, so the type tests may not notice the difference.
  // Without `NoInfer`, TypeScript would also guess the type of the data from here.
  /** Runs when the item is clicked, or chosen with Enter. */
  action?(item: MenuOption<NoInfer<Data>>, menu: ContextMenu<NoInfer<Data>>): void;
  /** The items of a submenu. */
  items?: readonly MenuItem<Data>[];
  /** Shows the item faded. It can't be used. */
  disabled?: boolean;
  /** Anything you want to keep with the item, for example to read it in `action`. The menu doesn't use it. */
  data?: Data;
  separator?: false;
}

/** A line between other items. It has no label, submenu and so on, but you can read these properties from any item. */
export interface MenuSeparator {
  /** A name for editing the line later, as for other items. */
  id?: string | null;
  separator: true;
  label?: undefined;
  html?: undefined;
  icon?: undefined;
  action?: undefined;
  items?: undefined;
  disabled?: undefined;
  data?: undefined;
}

/** One row of a menu. */
export type MenuItem<Data = unknown> = MenuOption<Data> | MenuSeparator;

export interface ContextMenuOptions<Data = unknown> {
  items?: readonly MenuItem<Data>[];
  /** Shows a search box above the items. */
  search?: boolean | { placeholder?: string };
  /** Closes the menu when an item with an action is clicked. The default is `true`. */
  autoClose?: boolean;
}

/** An item, as its `id` or as the object that `action` received. */
export type MenuTarget<Data = unknown> = string | MenuItem<Data>;

/** Where new items go. */
export type MenuPlace<Data = unknown> = { before: MenuTarget<Data> } | { into: MenuTarget<Data> };

const classes: Classes = {
  // Only this menu takes its sizes from CSS variables. superCm has settings for them.
  menu: 'scm-menu scm-sized',
  search: 'scm-search',
  list: 'scm-list',
  item: 'scm-item',
  parent: 'scm-parent',
  disabled: 'scm-disabled',
  separator: 'scm-separator',
  active: 'scm-active',
  open: 'scm-open',
  icon: 'scm-icon',
  text: 'scm-text',
  // superCm keeps the margin that the browser or the page gives the line, as the jQuery version did.
  line: 'scm-line scm-tight',
};

function toRow(item: StoredItem): Row {
  const label = item.label ? String(item.label) : '';
  const html = !!item.html;
  return {
    key: item.id ?? item,
    certain: item.id != null,
    source: item,
    separator: !!item.separator,
    disabled: !!item.disabled,
    submenu: Array.isArray(item.items),
    label,
    html,
    icon: item.icon ?? '',
    text: item.separator ? '' : visibleText(label, html),
  };
}

/** A context menu. TypeScript finds out the type of `data` from the items. */
export class ContextMenu<Data = unknown> {
  #tree: ItemTree;
  #engine: Engine;

  constructor({ items = [], search = false, autoClose = true }: ContextMenuOptions<Data> = {}) {
    this.#tree = new ItemTree(items);
    const below = (row: Row | null) => (row ? ((row.source as StoredItem).items ?? []) : this.#tree.items).map(toRow);
    this.#engine = new Engine({
      classes,
      ownsFocus: true,
      rows: (_level, parent) => below(parent),
      submenuToSearch: (row) => (row.separator ? [] : below(row)),
      action: (row) => {
        const item = row.source as StoredItem;
        return item.action ? () => item.action!(item, this) : null;
      },
      autoClose: () => autoClose,
      search: () => (search ? { placeholder: (search !== true && search.placeholder) || 'Search...' } : null),
      // The stylesheet reads the sizes from CSS variables.
      size: () => ({ minWidth: null, maxHeight: null, zIndex: null }),
    });
  }

  /** Opens the menu at the position of an event, or of any object with these two numbers. */
  open(event: { pageX: number; pageY: number }): void {
    this.#engine.open(event.pageX, event.pageY);
  }

  /** Closes the menu and its submenus. */
  close(): void {
    this.#engine.close();
  }

  get isOpen(): boolean {
    return this.#engine.isOpen;
  }

  /** The current items. Use the methods of the menu to change them. */
  get items(): readonly Readonly<MenuItem<Data>>[] {
    return this.#tree.items as readonly object[] as readonly MenuItem<Data>[];
  }

  /** Replaces all items. Submenus stay open if their item is still there. */
  setItems(items: readonly MenuItem<Data>[]): void {
    this.#tree = new ItemTree(items);
    this.#engine.redraw();
  }

  /** Changes some properties of an item. A property that is set to `undefined` is removed. */
  update(target: MenuTarget<Data>, changes: Partial<MenuOption<Data>> | Partial<MenuSeparator>): void {
    this.#tree.update(target, changes);
    this.#engine.redraw();
  }

  /** Adds one or more items. Without a place, they go to the end. */
  add(items: MenuItem<Data> | readonly MenuItem<Data>[], place?: MenuPlace<Data>): void {
    this.#tree.add(items, place);
    this.#engine.redraw();
  }

  remove(target: MenuTarget<Data>): void {
    this.#tree.remove(target);
    this.#engine.redraw();
  }

  /** Closes the menu and removes everything it added to the page. */
  destroy(): void {
    this.close();
  }
}
