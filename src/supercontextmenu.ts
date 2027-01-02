import { findContainer } from './container';
import { Engine } from './engine/engine';
import { visibleText } from './engine/search';
import type { Classes, Row } from './engine/types';
import { ItemTree, type StoredItem } from './items';

// `out` says that a menu or item with a certain type of data and icons fits where any kind is expected, but not the
// other way round. TypeScript could find that out itself, but what it finds depends on the order in which it checks.

/**
 * An item that can be clicked or opens a submenu. `Data` is the type of `data` and `Icon` the type of `icon`, in this
 * item and in its submenus.
 */
export interface MenuOption<out Data = unknown, out Icon = unknown> {
  /** A name for editing the item later. It must be unique in the menu, including its submenus. */
  id?: string | null;
  /** Plain text, unless `html` is `true`. */
  label?: string | null;
  /** Treats the label as HTML. Never use this with text from other people. */
  html?: boolean;
  /** CSS classes of an icon, such as `fa fa-plus`. If the menu has `renderIcon`, this can be anything else. */
  icon?: Icon;
  // This is a method, because `out` doesn't allow a property here. Without `NoInfer`, TypeScript would also guess the
  // types of the data and the icons from it.
  /** Runs when the item is clicked, or chosen with Enter. */
  action?(item: MenuOption<NoInfer<Data>, NoInfer<Icon>>, menu: ContextMenu<NoInfer<Data>, NoInfer<Icon>>): void;
  /** The items of a submenu. */
  items?: readonly MenuItem<Data, Icon>[];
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
export type MenuItem<Data = unknown, Icon = unknown> = MenuOption<Data, Icon> | MenuSeparator;

export interface ContextMenuOptions<Data = unknown, Icon = unknown> {
  items?: readonly MenuItem<Data, Icon>[];
  /** Shows a search box above the items. */
  search?: boolean | { placeholder?: string };
  /** Closes the menu when an item with an action is clicked. The default is `true`. */
  autoClose?: boolean;
  /**
   * Draws the `icon` of an item into an element of 20 by 20 pixels. It runs when the item appears, and again when its
   * `icon` is another value.
   *
   * It can return a function that cleans up, which runs before the icon is drawn again and when the item is gone. Then
   * it gets the same element again, with everything that is still in it. Otherwise it always gets a new one.
   */
  renderIcon?(element: HTMLElement, icon: NoInfer<Icon>): void | (() => void);
  /** Runs when the menu has opened. */
  onOpen?(): void;
  /** Runs when the menu has closed, whatever the reason. If an item was clicked, this runs before its action. */
  onClose?(): void;
  /**
   * The element that the menu is put into, for dialogs that the menu can't find by itself. It finds modal dialogs,
   * popovers and fullscreen elements of the browser. Otherwise it goes into `body`.
   */
  container?: Element | null | (() => Element | null | undefined);
}

/** An item, as its `id` or as the object that `action` received. */
export type MenuTarget<Data = unknown, Icon = unknown> = string | MenuItem<Data, Icon>;

/** Where new items go. */
export type MenuPlace<Data = unknown, Icon = unknown> = { before: MenuTarget<Data, Icon> } | { into: MenuTarget<Data, Icon> };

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

/** `customIcons` says whether the page draws the icons itself. */
function toRow(item: StoredItem, customIcons: boolean): Row {
  const label = item.label ? String(item.label) : '';
  const html = !!item.html;
  const icon = item.separator ? undefined : (item.icon ?? undefined);
  return {
    key: item.id ?? item,
    certain: item.id != null,
    source: item,
    separator: !!item.separator,
    disabled: !!item.disabled,
    submenu: Array.isArray(item.items),
    label,
    html,
    icon: customIcons ? '' : String(icon ?? ''),
    customIcon: customIcons ? icon : undefined,
    text: item.separator ? '' : visibleText(label, html),
  };
}

/** A context menu. TypeScript finds out the types of `data` and `icon` from the items. */
export class ContextMenu<out Data = unknown, out Icon = unknown> {
  #tree: ItemTree;
  #options: Omit<ContextMenuOptions<Data, Icon>, 'items'>;
  #engine: Engine;

  constructor({ items = [], ...options }: ContextMenuOptions<Data, Icon> = {}) {
    this.#tree = new ItemTree(items);
    this.#options = options;
    const below = (row: Row | null) =>
      (row ? ((row.source as StoredItem).items ?? []) : this.#tree.items).map((item) => toRow(item, !!this.#options.renderIcon));
    this.#engine = new Engine({
      classes,
      ownsFocus: true,
      rows: (_level, parent) => below(parent),
      submenuToSearch: (row) => (row.separator ? [] : below(row)),
      action: (row) => {
        const item = row.source as StoredItem;
        return item.action ? () => item.action!(item, this) : null;
      },
      autoClose: () => this.#options.autoClose ?? true,
      search: () => {
        const { search } = this.#options;
        return search ? { placeholder: (search !== true && search.placeholder) || 'Search...' } : null;
      },
      // The stylesheet reads the sizes from CSS variables.
      size: () => ({ minWidth: null, maxHeight: null, zIndex: null }),
      drawIcon: (element, icon) => this.#options.renderIcon?.(element, icon as Icon),
      opened: () => this.#options.onOpen?.(),
      closed: () => this.#options.onClose?.(),
    });
  }

  /**
   * Opens the menu at the position of an event, or of any object with these two numbers. `target` says where the menu
   * was opened, so that it can find the dialog around it. Without it, the menu looks at the element with the focus.
   */
  open(event: { pageX: number; pageY: number; target?: EventTarget | null }): void {
    const { container } = this.#options;
    const wanted = typeof container === 'function' ? container() : container;
    this.#engine.open(event.pageX, event.pageY, findContainer(wanted, event.target));
  }

  /** Closes the menu and its submenus. */
  close(): void {
    this.#engine.close();
  }

  get isOpen(): boolean {
    return this.#engine.isOpen;
  }

  /** The current items. Use the methods of the menu to change them. */
  get items(): readonly Readonly<MenuItem<Data, Icon>>[] {
    return this.#tree.items as readonly object[] as readonly MenuItem<Data, Icon>[];
  }

  /** Replaces all items. Submenus stay open if their item is still there. */
  setItems(items: readonly MenuItem<Data, Icon>[]): void {
    this.setOptions({ items });
  }

  /**
   * Changes some of the options. One that is `undefined` gets its default, and one that isn't named stays as it is.
   * `search` and `container` count from the next time that the menu opens, and everything else at once. Another
   * `renderIcon` doesn't draw the icons again that are already there.
   */
  setOptions(options: ContextMenuOptions<Data, Icon>): void {
    const { items = [], ...others } = options;
    // This comes first, because it throws if an id is used twice. Then nothing has changed.
    if ('items' in options) this.#tree = new ItemTree(items);
    Object.assign(this.#options, others);
    this.#engine.redraw();
  }

  /** Changes some properties of an item. A property that is set to `undefined` is removed. */
  update(target: MenuTarget<Data, Icon>, changes: Partial<MenuOption<Data, Icon>> | Partial<MenuSeparator>): void {
    this.#tree.update(target, changes);
    this.#engine.redraw();
  }

  /** Adds one or more items. Without a place, they go to the end. */
  add(items: MenuItem<Data, Icon> | readonly MenuItem<Data, Icon>[], place?: MenuPlace<Data, Icon>): void {
    this.#tree.add(items, place);
    this.#engine.redraw();
  }

  remove(target: MenuTarget<Data, Icon>): void {
    this.#tree.remove(target);
    this.#engine.redraw();
  }

  /** Closes the menu and removes everything it added to the page. */
  destroy(): void {
    this.close();
  }
}
