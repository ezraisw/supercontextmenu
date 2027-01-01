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
    search?: boolean | {
        placeholder?: string;
    };
    /** Closes the menu when an item with an action is clicked. The default is `true`. */
    autoClose?: boolean;
}
/** An item, as its `id` or as the object that `action` received. */
export type MenuTarget<Data = unknown> = string | MenuItem<Data>;
/** Where new items go. */
export type MenuPlace<Data = unknown> = {
    before: MenuTarget<Data>;
} | {
    into: MenuTarget<Data>;
};
/** A context menu. TypeScript finds out the type of `data` from the items. */
export declare class ContextMenu<Data = unknown> {
    #private;
    constructor({ items, search, autoClose }?: ContextMenuOptions<Data>);
    /** Opens the menu at the position of an event, or of any object with these two numbers. */
    open(event: {
        pageX: number;
        pageY: number;
    }): void;
    /** Closes the menu and its submenus. */
    close(): void;
    get isOpen(): boolean;
    /** The current items. Use the methods of the menu to change them. */
    get items(): readonly Readonly<MenuItem<Data>>[];
    /** Replaces all items. Submenus stay open if their item is still there. */
    setItems(items: readonly MenuItem<Data>[]): void;
    /** Changes some properties of an item. A property that is set to `undefined` is removed. */
    update(target: MenuTarget<Data>, changes: Partial<MenuOption<Data>> | Partial<MenuSeparator>): void;
    /** Adds one or more items. Without a place, they go to the end. */
    add(items: MenuItem<Data> | readonly MenuItem<Data>[], place?: MenuPlace<Data>): void;
    remove(target: MenuTarget<Data>): void;
    /** Closes the menu and removes everything it added to the page. */
    destroy(): void;
}
