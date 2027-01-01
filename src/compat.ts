import { Engine } from './engine/engine';
import { visibleText } from './engine/search';
import type { Classes, Row } from './engine/types';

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
  // With `unknown`, TypeScript would reject options that have an interface of your own.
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
  createMenu(options: SuperCmOption[], event: { pageX: number; pageY: number }): void;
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

// The old names stay next to the new ones, so that stylesheets made for the jQuery version still work.
const classes: Classes = {
  menu: 'scm-menu context-menu',
  search: 'scm-search context-menu-search',
  list: 'scm-list context-menu-options',
  item: 'scm-item context-menu-option',
  parent: 'scm-parent context-menu-submenu',
  disabled: 'scm-disabled context-menu-disabled',
  separator: 'scm-separator context-menu-separator',
  active: 'scm-active active',
  open: 'scm-open active-submenu',
  icon: 'scm-icon option-icon',
  text: 'scm-text option-text',
  line: 'scm-line option-separator',
};

const toLength = (value: number | string | null) => (typeof value === 'number' ? `${value}px` : value);

/** Creates an object with the same functions and settings as the jQuery version had. */
export function createSuperCm(): SuperCm {
  const settings: SuperCmSettings = {
    minWidth: null,
    maxHeight: null,
    autoClose: false,
    searchBar: false,
    searchBarPlaceholder: 'Search...',
    zIndex: 50,
    htmlLabels: false,
  };

  /** The options of each open level. Editing changes only these, and a redraw shows them. */
  const levels: SuperCmOption[][] = [];
  let firstOptions: SuperCmOption[] = [];

  const toRow = (option: SuperCmOption): Row => {
    const label = option.label ? String(option.label) : '';
    return {
      key: option,
      certain: false,
      source: option,
      separator: !!option.separator,
      disabled: !!option.disabled,
      submenu: !!option.submenu,
      label,
      html: settings.htmlLabels,
      // jQuery also took an array of classes.
      icon: option.icon ? [option.icon].flat().join(' ') : '',
      text: visibleText(label, settings.htmlLabels),
    };
  };

  const engine = new Engine({
    classes,
    ownsFocus: false,
    rows: (level) => levels[level]!.map(toRow),
    submenuToSearch: (row) => ((row.source as SuperCmOption).submenu || []).map(toRow),
    action: (row, level, position) => {
      const option = row.source as SuperCmOption;
      return option.action ? () => option.action!(option, level, position) : null;
    },
    autoClose: () => settings.autoClose,
    search: () => (settings.searchBar ? { placeholder: settings.searchBarPlaceholder } : null),
    size: (level) => ({
      minWidth: toLength(settings.minWidth),
      // The jQuery version overrode a max-height from the page's own CSS too.
      maxHeight: toLength(settings.maxHeight) ?? 'none',
      zIndex: String(settings.zIndex + level),
    }),
    levelOpened: (level, parent) => {
      levels[level] = parent ? (parent.source as SuperCmOption).submenu! : firstOptions;
    },
    levelClosed: (level) => {
      levels.length = level;
    },
  });

  // Creating the object on a server is fine, but there is nothing to listen to.
  if (typeof document !== 'undefined') engine.listenFromNowOn();

  const optionsOf = (level: number): SuperCmOption[] => {
    const options = levels[level];
    if (!options) throw new Error(`Menu level ${level} is not open`);
    return options;
  };

  return {
    settings,
    createMenu(options, event) {
      firstOptions = options;
      engine.open(event.pageX, event.pageY);
    },
    destroyMenu() {
      engine.close();
    },
    updateMenu(repositionX, repositionY) {
      engine.redraw({ x: repositionX, y: repositionY });
    },
    updateMenuIndex(level, repositionX, repositionY) {
      optionsOf(level);
      engine.redraw({ level, x: repositionX, y: repositionY });
    },
    getMenuOptions(level) {
      return optionsOf(level);
    },
    addMenuOption(level, option, position) {
      const options = optionsOf(level);
      options.splice(position === undefined ? options.length : position, 0, option);
    },
    addMenuOptions(level, options, position) {
      // As in the jQuery version, the caller's array changes only if there is a position, and a single option works too.
      if (position === undefined) levels[level] = optionsOf(level).concat(options);
      else optionsOf(level).splice(position, 0, ...[options].flat());
    },
    deleteMenuOption(level, position) {
      optionsOf(level).splice(position, 1);
    },
    setMenuOption(level, position, option) {
      optionsOf(level)[position] = option;
    },
    setMenuOptions(level, options) {
      optionsOf(level);
      levels[level] = options;
    },
    isOpen() {
      return engine.isOpen;
    },
  };
}
