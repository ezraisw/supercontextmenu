import { Engine } from './engine/engine';
import { visibleText } from './engine/search';
import type { Classes, Row } from './engine/types';
import { ItemTree } from './items';

/** One row of a menu. Any other property is your own data, and you can read it from `item` in `action`. */
export interface MenuItem {
  /** A name for editing the item later. It must be unique in the menu, including its submenus. */
  id?: string | null;
  /** Plain text, unless `html` is `true`. */
  label?: string | null;
  /** Treats the label as HTML. Never use this with text from other people. */
  html?: boolean;
  /** CSS classes of an icon, such as `fa fa-plus`. */
  icon?: string;
  /** Runs when the item is clicked, or chosen with Enter. */
  action?: (item: MenuItem, menu: ContextMenu) => void;
  /** The items of a submenu. */
  items?: readonly MenuItem[];
  /** Shows the item faded. It can't be used. */
  disabled?: boolean;
  /** Draws a line and ignores the other properties. */
  separator?: boolean;
  // With `unknown`, TypeScript would reject items that have an interface of your own.
  [data: string]: any;
}

export interface MenuOptions {
  items?: readonly MenuItem[];
  /** Shows a search box above the items. */
  search?: boolean | { placeholder?: string };
  /** Closes the menu when an item with an action is clicked. The default is `true`. */
  autoClose?: boolean;
}

/** An item, as its `id` or as the object that `action` received. */
export type MenuTarget = string | MenuItem;

/** Where new items go. */
export type MenuPlace = { before: MenuTarget } | { into: MenuTarget };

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

function toRow(item: MenuItem): Row {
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

export class ContextMenu {
  #tree: ItemTree;
  #engine: Engine;

  constructor({ items = [], search = false, autoClose = true }: MenuOptions = {}) {
    this.#tree = new ItemTree(items);
    const below = (row: Row | null) => (row ? ((row.source as MenuItem).items ?? []) : this.#tree.items).map(toRow);
    this.#engine = new Engine({
      classes,
      ownsFocus: true,
      rows: (_level, parent) => below(parent),
      submenuToSearch: (row) => (row.separator ? [] : below(row)),
      action: (row) => {
        const item = row.source as MenuItem;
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
  get items(): readonly Readonly<MenuItem>[] {
    return this.#tree.items;
  }

  /** Replaces all items. Submenus stay open if their item is still there. */
  setItems(items: readonly MenuItem[]): void {
    this.#tree = new ItemTree(items);
    this.#engine.redraw();
  }

  /** Changes some properties of an item. A property that is set to `undefined` is removed. */
  update(target: MenuTarget, changes: Partial<MenuItem>): void {
    this.#tree.update(target, changes);
    this.#engine.redraw();
  }

  /** Adds one or more items. Without a place, they go to the end. */
  add(items: MenuItem | readonly MenuItem[], place?: MenuPlace): void {
    this.#tree.add(items, place);
    this.#engine.redraw();
  }

  remove(target: MenuTarget): void {
    this.#tree.remove(target);
    this.#engine.redraw();
  }

  /** Closes the menu and removes everything it added to the page. */
  destroy(): void {
    this.close();
  }
}
