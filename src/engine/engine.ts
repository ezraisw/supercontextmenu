import { afterChange, attempt, change } from './change';
import { createLevel, drawRows, markRows, rowsToShow } from './draw';
import { focusLevel, levelWithFocus, makeFocusable, nameHighlighted } from './focus';
import { dropIcon, prepareIcon, type CustomIcon } from './icons';
import { listenToKeys } from './keyboard';
import { findRow, usable } from './match';
import { listenToMouse, type Mouse } from './mouse';
import { place } from './place';
import { searchRows } from './search';
import type { Host, Row } from './types';

/** An open menu or submenu. */
export interface Level {
  readonly element: HTMLElement;
  readonly input: HTMLInputElement | null;
  readonly list: HTMLElement;
  /** The rows as they were last drawn. */
  rows: Row[];
  /** The custom icons, at the positions of their rows. */
  icons: (CustomIcon | undefined)[];
  /** The position of the row whose submenu is open, or -1. */
  openPosition: number;
  /** Where the level is on the page. */
  x: number;
  y: number;
  placed: boolean;
  /** The last scroll position that the engine knows about, as the browser reports it. */
  scrollTop: number;
}

export interface RowPlace {
  level: number;
  position: number;
}

/** The level the keyboard works in. Position -1 means that none of its rows is highlighted. */
export interface Active extends RowPlace {
  by: 'mouse' | 'keyboard';
}

/** Only one menu is open at a time. */
let current: Engine | null = null;

/** The open levels of one menu, and everything that happens to them. */
export class Engine {
  readonly levels: Level[] = [];
  /** Where the first menu was opened, on the page. */
  start = { x: 0, y: 0 };
  /** What the menu is inside of instead of the body. It is then in the top layer of the browser, as a popover. */
  container: Element | null = null;
  active: Active | null = null;
  #host: Host;
  /** The time that the menu is open now, or was last. `told` says whether the host knows that it opened. */
  #opening = { told: false, over: true };
  #listeners = new AbortController();
  /** Whether the handlers of the page on document run after those of the menu. See `listenFromNowOn`. */
  #listensAlways = false;
  #mouse: Mouse | null = null;
  /** What had the focus before the menu opened. */
  #focusedBefore: Element | null = null;
  /** The start of all ids. It is random, because a page can contain two copies of this code. */
  #id = `scm-${Math.random().toString(36).slice(2, 10)}`;

  constructor(host: Host) {
    this.#host = host;
  }

  /** Whether the menu takes the keyboard focus while it is open. */
  get ownsFocus(): boolean {
    return this.#host.ownsFocus;
  }

  /** Whether a menu is on the page. It is not if the page removed it. */
  get isOpen(): boolean {
    return !!this.levels[0]?.element.isConnected;
  }

  open(x: number, y: number, container: Element | null = null): void {
    change(() => this.#open(x, y, container));
  }

  #open(x: number, y: number, container: Element | null): void {
    if (current) current.#end(true);
    this.#focusedBefore = document.activeElement;
    if (current) {
      // The focus went back, and the page answered that by opening another menu.
      this.#focusedBefore = current.#focusedBefore;
      current.#end(false);
    }
    current = this;
    this.start = { x, y };
    this.container = container;
    const opening = { told: false, over: false };
    this.#opening = opening;
    this.#listeners = new AbortController();
    const { signal } = this.#listeners;
    if (!this.#listensAlways) {
      this.#listen({ signal });
      // The keys come first here, so that shortcuts of the page can see that the menu used them. Inside a dialog, they
      // also have to come before those of the dialog, because it would close at Escape.
      listenToKeys(this, container ? window : document, { signal, capture: true });
    }
    this.#mouse = listenToMouse(this, signal);
    this.#openLevel(null);
    this.focusLevel(0);
    // When the focus moved, the page can already have closed the menu.
    if (this.#host.ownsFocus && !opening.over) this.#watchContainer(signal);
    afterChange(() => {
      if (opening.over) return;
      opening.told = true;
      attempt(() => this.#host.opened?.());
    });
  }

  /** Closes the menu if the page closes, hides or removes what it is in. */
  #watchContainer(signal: AbortSignal): void {
    const { element } = this.levels[0]!;
    const observer = new ResizeObserver(() => {
      if (!element.getClientRects().length) this.close();
    });
    observer.observe(element);
    signal.addEventListener('abort', () => observer.disconnect());

    // A dialog or popover that fades out can still be seen for a moment, but these events come at once.
    const { container } = this;
    const ended = (event: Event) => {
      // Something inside can send such an event too.
      if (event.target !== container) return;
      // The event of a dialog comes late, so the page can already have shown it again.
      const isClosed = event.type === 'close' ? !(container as HTMLDialogElement).open : (event as ToggleEvent).newState === 'closed';
      if (isClosed) this.close();
    };
    for (const type of ['close', 'toggle']) container?.addEventListener(type, ended, { signal });
  }

  /**
   * Listens to the page all the time, and not only while a menu is open. Handlers that the page adds later then run
   * after those of the menu, so they find the menu closed and its keys used, as in the jQuery version.
   */
  listenFromNowOn(): void {
    this.#listensAlways = true;
    this.#listen({});
    listenToKeys(this, document, {});
  }

  /** Closes the menu when something happens outside. */
  #listen(options: AddEventListenerOptions): void {
    // The browser gives the focus to whatever was pressed.
    document.addEventListener('mousedown', () => this.close(false), options);
    window.addEventListener('scroll', () => this.close(), options);
    window.addEventListener('resize', () => this.close(), options);
  }

  /** Closes the menu. The focus goes back to where it was, unless the page has moved it in the meantime. */
  close(returnFocus = true): void {
    if (this.levels.length) change(() => this.#end(returnFocus));
  }

  #end(returnFocus: boolean): void {
    const hasFocus = this.#host.ownsFocus && levelWithFocus(this.levels) !== -1;
    const opening = this.#opening;
    opening.over = true;
    this.#listeners.abort();
    this.closeFrom(0);
    current = null;
    afterChange(() => {
      if (opening.told) attempt(() => this.#host.closed?.());
    });
    // Not only HTML elements can have the focus, but also SVG ones.
    if (hasFocus && returnFocus) (this.#focusedBefore as HTMLOrSVGElement | null)?.focus?.({ preventScroll: true });
  }

  /** Closes this level and all deeper ones. */
  closeFrom(level: number): void {
    if (this.levels.length > level) change(() => this.#closeFrom(level));
  }

  #closeFrom(level: number): void {
    if (level > 0 && levelWithFocus(this.levels) >= level) {
      this.focusLevel(level - 1);
      // The page can answer a moving focus by closing the whole menu.
      if (this.levels.length <= level) return;
    }
    while (this.levels.length > level) {
      const { element, icons } = this.levels.pop()!;
      element.remove();
      icons.forEach(dropIcon);
      this.#host.levelClosed?.(this.levels.length);
    }
    if (this.active && this.active.level >= level) {
      this.active = this.#host.ownsFocus && level > 0 ? { level: level - 1, position: -1, by: 'keyboard' } : null;
    }
    if (level === 0) return;
    this.levels[level - 1]!.openPosition = -1;
    this.#mark();
    this.#mouse!.contentMoved();
  }

  /** Moves the keyboard focus into a level, if this menu takes the focus at all. */
  focusLevel(index: number): void {
    const level = this.levels[index];
    if (this.#host.ownsFocus && level) focusLevel(level);
  }

  /** Opens the submenu of a row. Returns `false` if it is already open. */
  openSubmenu(level: number, position: number): boolean {
    return change(() => this.#openSubmenu(level, position));
  }

  #openSubmenu(level: number, position: number): boolean {
    const parent = this.levels[level]!;
    if (parent.openPosition === position) return false;
    this.closeFrom(level + 1);
    if (!this.levels.includes(parent)) return false;
    parent.openPosition = position;
    this.#openLevel(parent.rows[position]!);
    return true;
  }

  highlight(level: number, position: number, by: Active['by']): void {
    this.active = { level, position, by };
    this.#mark();
  }

  clearHighlight(): void {
    this.active = null;
    if (this.#host.ownsFocus) {
      const focused = levelWithFocus(this.levels);
      this.active = { level: focused === -1 ? this.levels.length - 1 : focused, position: -1, by: 'keyboard' };
    }
    this.#mark();
  }

  /** Scrolls the list of a level until the row is visible. Scrolling closes the submenu, as it does by mouse. */
  scrollToRow(index: number, position: number): void {
    const level = this.levels[index]!;
    const row = level.list.children[position]!.getBoundingClientRect();
    const list = level.list.getBoundingClientRect();
    const before = level.list.scrollTop;
    // Some browsers only scroll by whole pixels. Rounding outwards shows all of the row there too.
    if (row.top < list.top) level.list.scrollTop = Math.floor(before + row.top - list.top);
    else if (row.bottom > list.bottom) level.list.scrollTop = Math.ceil(before + row.bottom - list.bottom);

    if (level.list.scrollTop === before) return;
    // The browser can still change the value, so it is read back. That is how the late scroll event is recognized.
    level.scrollTop = level.list.scrollTop;
    this.closeFrom(index + 1);
    this.#mouse!.contentMoved();
  }

  /** Does what a click on a row does. */
  run(level: number, position: number): void {
    const row = this.levels[level]!.rows[position];
    const action = usable(row) && this.#host.action(row, level, position);
    if (!action) return;
    if (this.#host.autoClose()) this.close();
    else this.closeFrom(level + 1);
    // This comes last, because the action may do anything, such as opening another menu.
    action();
  }

  /**
   * Shows the current rows of one level, or of all of them. `x` and `y` say in which directions the levels may
   * move. Submenus and the highlight stay with their rows.
   */
  redraw({ level, x = true, y = true }: { level?: number; x?: boolean; y?: boolean } = {}): void {
    if (this.levels.length) change(() => this.#redraw(level, x, y));
  }

  #redraw(level: number | undefined, x: boolean, y: boolean): void {
    const last = level ?? Infinity;
    for (let index = level ?? 0; index < this.levels.length; index++) {
      // Deeper levels still have to follow their rows.
      if (index <= last) this.#redrawLevel(index);
      // A submenu that closed moved the focus, and the page can answer that by closing the whole menu.
      if (!this.levels.length) return;
      place(this, this.#host, index, { x, y });
    }

    // The next click hits the row under the mouse, so that is the row to highlight.
    if (this.active?.by === 'mouse' && this.active.position !== -1) {
      const under = this.#mouse!.rowUnderMouse();
      if (under && usable(this.levels[under.level]!.rows[under.position])) this.highlight(under.level, under.position, 'mouse');
      else this.clearHighlight();
    }
    this.#mark();
    this.#mouse!.contentMoved();
  }

  #redrawLevel(index: number): void {
    const level = this.levels[index]!;
    const above = this.levels[index - 1];
    const find = this.#draw(index, above ? above.rows[above.openPosition]! : null, false);

    if (level.openPosition !== -1) {
      const position = find(level.openPosition);
      const row = level.rows[position];
      if (usable(row) && row.submenu) level.openPosition = position;
      else this.closeFrom(index + 1);
    }
    const { active } = this;
    if (active?.level === index && active.position !== -1 && active.by === 'keyboard') {
      const position = find(active.position);
      if (usable(level.rows[position])) this.highlight(index, position, 'keyboard');
      else this.clearHighlight();
    }
  }

  /** Where the row is that contains this element of the page, or `null` if none does. */
  locate(target: EventTarget | null): RowPlace | null {
    for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
      const level = this.levels.findIndex(({ list }) => list === element.parentElement);
      if (level !== -1) return { level, position: Array.from(element.parentElement!.children).indexOf(element) };
    }
    return null;
  }

  /** What the user is searching for, or an empty string. */
  get #keyword(): string {
    return this.levels[0]?.input?.value.trim().toLowerCase() ?? '';
  }

  /** Shows the results while the user types. */
  #search(): void {
    this.closeFrom(1);
    this.#draw(0, null, true);
    const first = this.#keyword ? this.levels[0]!.rows.findIndex(usable) : -1;
    if (first === -1) this.clearHighlight();
    else this.highlight(0, first, 'keyboard');
    // The menu doesn't move up or down, so that the search box stays where it is.
    place(this, this.#host, 0, { x: true, y: false });
    if (first !== -1) this.scrollToRow(0, first);
    this.#mouse!.contentMoved();
  }

  /**
   * Draws the current rows of a level. Returns a function that finds out where a row went.
   *
   * `sameObjects` says that the rows can't have been replaced by new objects for the same things.
   */
  #draw(index: number, parent: Row | null, sameObjects: boolean): (position: number) => number {
    const level = this.levels[index]!;
    const before = level.rows;
    let rows = this.#host.rows(index, parent);
    const keyword = index === 0 ? this.#keyword : '';
    if (keyword) rows = searchRows(rows, keyword, (row) => this.#host.submenuToSearch(row));
    const now = rowsToShow(rows);
    const find = (position: number) => {
      const row = before[position]!;
      return findRow(sameObjects ? { ...row, certain: true } : row, position, before, now);
    };
    level.icons = this.#moveIcons(level.icons, now, find);
    const scrollTop = level.list.scrollTop;
    drawRows(level.list, now, level.icons, this.#host.classes);
    level.rows = now;
    // A list that became shorter can't stay where it was. That is not the user scrolling.
    if (level.list.scrollTop !== scrollTop) level.scrollTop = level.list.scrollTop;
    this.#mouse!.rowsChanged(index, find);
    return find;
  }

  /** The custom icons for the rows of a level. Those that were there before stay with their rows. */
  #moveIcons(before: Level['icons'], rows: Row[], find: (position: number) => number): Level['icons'] {
    const moved: Level['icons'] = [];
    before.forEach((icon, position) => {
      // Finding a row takes time, and long menus often have no custom icons.
      if (!icon) return;
      const row = find(position);
      if (row === -1) dropIcon(icon);
      else moved[row] = icon;
    });
    return rows.map((row, position) => {
      if (row.customIcon !== undefined) return prepareIcon(moved[position], row.customIcon, this.#host);
      dropIcon(moved[position]);
      return undefined;
    });
  }

  #mark(): void {
    this.levels.forEach((level, index) => {
      const highlighted = this.active?.level === index ? this.active.position : -1;
      markRows(level.list, highlighted, level.openPosition, this.#host.classes);
      if (this.#host.ownsFocus) nameHighlighted(level, highlighted);
    });
  }

  /** Opens the next level. `parent` is the row it belongs to. */
  #openLevel(parent: Row | null): void {
    const index = this.levels.length;
    const { classes } = this.#host;
    this.#host.levelOpened?.(index, parent);
    const elements = createLevel(classes, index === 0 ? this.#host.search() : null);
    const level: Level = { ...elements, rows: [], icons: [], openPosition: -1, x: 0, y: 0, placed: false, scrollTop: 0 };
    if (this.#host.ownsFocus) makeFocusable(level, `${this.#id}-${index}`);
    this.levels.push(level);
    this.active = { level: index, position: -1, by: 'keyboard' };

    // The page doesn't see presses inside the menu. Pages open and close menus when they see one.
    level.element.addEventListener('mousedown', (event) => {
      event.stopPropagation();
      // Pressing a row would take the focus away from the menu.
      if (this.#host.ownsFocus && event.target !== level.input) event.preventDefault();
    });
    level.element.addEventListener('contextmenu', (event) => {
      event.stopPropagation();
      // The menu of the browser stays available in the search box, because people paste there.
      if (event.target !== level.input) event.preventDefault();
    });
    level.element.addEventListener('click', (event) => {
      const row = this.locate(event.target);
      if (row) this.run(row.level, row.position);
    });
    level.list.addEventListener('scroll', () => change(() => this.#mouse!.listScrolled(level)));
    level.input?.addEventListener('input', () => change(() => this.#search()));

    (this.container ?? document.body).append(level.element);
    if (this.container) {
      level.element.popover = 'manual';
      level.element.showPopover();
    }
    this.#draw(index, parent, true);
    place(this, this.#host, index, { x: true, y: true });
    this.#mark();
    this.#mouse!.contentMoved();
    // Without preventScroll, the page could scroll, and that would close the menu.
    level.input?.focus({ preventScroll: true });
  }
}
