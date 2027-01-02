/** A row as the engine sees it. The host builds new ones for every draw. */
export interface Row {
  /** What identifies the row after an edit. */
  key: unknown;
  /** If the key is missing after an edit, the row is certain to be gone. */
  certain: boolean;
  /** The item or option object that the row shows. */
  source: unknown;
  separator: boolean;
  disabled: boolean;
  submenu: boolean;
  /** An empty label draws no text element. */
  label: string;
  /** Whether the label is HTML. */
  html: boolean;
  /** Classes of the icon, or an empty string. */
  icon: string;
  /** An icon that the host draws itself, or `undefined`. */
  customIcon?: unknown;
  /** What search looks at. An empty text is never found. */
  text: string;
}

/** The class names of each element. One entry can hold several names, separated by spaces. */
export interface Classes {
  menu: string;
  search: string;
  list: string;
  /** Exactly one of the next four is on a row. */
  item: string;
  parent: string;
  disabled: string;
  separator: string;
  /** The highlighted row. */
  active: string;
  /** The row whose submenu is open. */
  open: string;
  icon: string;
  text: string;
  line: string;
}

/** What the engine asks the API that uses it. Level 0 is the first menu. */
export interface Host {
  readonly classes: Classes;
  /** Whether the menu takes the keyboard focus while it is open. */
  readonly ownsFocus: boolean;
  /** The current rows of an open level. `parent` is the row the level belongs to. */
  rows(level: number, parent: Row | null): Row[];
  /** The rows below a row, for a search. The submenu doesn't open. */
  submenuToSearch(row: Row): Row[];
  /** What a click on the row runs, or `null` if it does nothing. */
  action(row: Row, level: number, position: number): (() => void) | null;
  autoClose(): boolean;
  /** Asked when a menu opens. `null` means no search box. */
  search(): { placeholder: string } | null;
  /** Inline styles for a level, as CSS values. `null` leaves a style to the stylesheet. */
  size(level: number): { minWidth: string | null; maxHeight: string | null; zIndex: string | null };
  /** Called before the first `rows()` of that level. */
  levelOpened?(level: number, parent: Row | null): void;
  levelClosed?(level: number): void;
  /** Draws a `customIcon` into its element. If it returns a function, that one cleans up. */
  drawIcon?(element: HTMLElement, icon: unknown): unknown;
  /** Called when the menu is open and has the focus. */
  opened?(): void;
  /** Called when the menu is closed and the focus is back. Only after `opened`. */
  closed?(): void;
}
