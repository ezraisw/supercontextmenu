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
    search?: boolean | {
        placeholder?: string;
    };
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
export type MenuPlace<Data = unknown, Icon = unknown> = {
    before: MenuTarget<Data, Icon>;
} | {
    into: MenuTarget<Data, Icon>;
};
/** A context menu. TypeScript finds out the types of `data` and `icon` from the items. */
export declare class ContextMenu<out Data = unknown, out Icon = unknown> {
    #private;
    constructor({ items, ...options }?: ContextMenuOptions<Data, Icon>);
    /**
     * Opens the menu at the position of an event, or of any object with these two numbers. `target` says where the menu
     * was opened, so that it can find the dialog around it. Without it, the menu looks at the element with the focus.
     */
    open(event: {
        pageX: number;
        pageY: number;
        target?: EventTarget | null;
    }): void;
    /** Closes the menu and its submenus. */
    close(): void;
    get isOpen(): boolean;
    /** The current items. Use the methods of the menu to change them. */
    get items(): readonly Readonly<MenuItem<Data, Icon>>[];
    /** Replaces all items. Submenus stay open if their item is still there. */
    setItems(items: readonly MenuItem<Data, Icon>[]): void;
    /**
     * Changes some of the options. One that is `undefined` gets its default, and one that isn't named stays as it is.
     * `search` and `container` count from the next time that the menu opens, and everything else at once. Another
     * `renderIcon` doesn't draw the icons again that are already there.
     */
    setOptions(options: ContextMenuOptions<Data, Icon>): void;
    /** Changes some properties of an item. A property that is set to `undefined` is removed. */
    update(target: MenuTarget<Data, Icon>, changes: Partial<MenuOption<Data, Icon>> | Partial<MenuSeparator>): void;
    /** Adds one or more items. Without a place, they go to the end. */
    add(items: MenuItem<Data, Icon> | readonly MenuItem<Data, Icon>[], place?: MenuPlace<Data, Icon>): void;
    remove(target: MenuTarget<Data, Icon>): void;
    /** Closes the menu and removes everything it added to the page. */
    destroy(): void;
}
