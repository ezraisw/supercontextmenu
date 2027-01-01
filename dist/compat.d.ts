/** One row of a menu. Any other property is your own data, and you can read it from `option` in `action`. */
export interface SuperCmOption {
    /** Plain text, unless `settings.htmlLabels` is `true`. */
    label?: string | null;
    /** CSS classes of an icon, such as `fa fa-plus`. */
    icon?: string;
    /** Runs when the option is clicked, or chosen with Enter. */
    action?: (this: SuperCmOption, option: SuperCmOption, contextMenuIndex: number, optionIndex: number) => void;
    submenu?: SuperCmOption[];
    disabled?: boolean;
    /** Draws a line and ignores the other properties. */
    separator?: boolean;
    [data: string]: any;
}
/** Change these properties one by one. Replacing the whole object has no effect. */
export interface SuperCmSettings {
    /** A number of pixels or a CSS length. */
    minWidth: number | string | null;
    /** A number of pixels or a CSS length. */
    maxHeight: number | string | null;
    /** Closes the menu when an option with an action is clicked. */
    autoClose: boolean;
    searchBar: boolean;
    searchBarPlaceholder: string;
    zIndex: number;
    /** Treats all labels as HTML. Never use this with text from other people. */
    htmlLabels: boolean;
}
/** In these functions, level 0 is the first menu, and each submenu is one level deeper. */
export interface SuperCm {
    settings: SuperCmSettings;
    /** Opens a menu at the position of an event. */
    createMenu(options: SuperCmOption[], event: {
        pageX: number;
        pageY: number;
    }): void;
    destroyMenu(): void;
    /** Shows the changes in all levels. `false` stops them from moving in that direction. */
    updateMenu(repositionX?: boolean, repositionY?: boolean): void;
    /** Shows the changes in one level. */
    updateMenuIndex(level: number, repositionX?: boolean, repositionY?: boolean): void;
    getMenuOptions(level: number): SuperCmOption[];
    /** Adds an option at a position, or at the end. */
    addMenuOption(level: number, option: SuperCmOption, position?: number): void;
    addMenuOptions(level: number, options: SuperCmOption[], position?: number): void;
    deleteMenuOption(level: number, position: number): void;
    setMenuOption(level: number, position: number, option: SuperCmOption): void;
    setMenuOptions(level: number, options: SuperCmOption[]): void;
    isOpen(): boolean;
}
/** Creates an object with the same functions and settings as the jQuery version had. */
export declare function createSuperCm(): SuperCm;
