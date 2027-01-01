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
    [data: string]: any;
}
export interface MenuOptions {
    items?: readonly MenuItem[];
    /** Shows a search box above the items. */
    search?: boolean | {
        placeholder?: string;
    };
    /** Closes the menu when an item with an action is clicked. The default is `true`. */
    autoClose?: boolean;
}
/** An item, as its `id` or as the object that `action` received. */
export type MenuTarget = string | MenuItem;
/** Where new items go. */
export type MenuPlace = {
    before: MenuTarget;
} | {
    into: MenuTarget;
};
export declare class ContextMenu {
    #private;
    constructor({ items, search, autoClose }?: MenuOptions);
    /** Opens the menu at the position of an event, or of any object with these two numbers. */
    open(event: {
        pageX: number;
        pageY: number;
    }): void;
    /** Closes the menu and its submenus. */
    close(): void;
    get isOpen(): boolean;
    /** The current items. Use the methods of the menu to change them. */
    get items(): readonly Readonly<MenuItem>[];
    /** Replaces all items. Submenus stay open if their item is still there. */
    setItems(items: readonly MenuItem[]): void;
    /** Changes some properties of an item. A property that is set to `undefined` is removed. */
    update(target: MenuTarget, changes: Partial<MenuItem>): void;
    /** Adds one or more items. Without a place, they go to the end. */
    add(items: MenuItem | readonly MenuItem[], place?: MenuPlace): void;
    remove(target: MenuTarget): void;
    /** Closes the menu and removes everything it added to the page. */
    destroy(): void;
}
