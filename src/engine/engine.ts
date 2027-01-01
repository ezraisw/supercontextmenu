import { createLevel, drawRows, markRows } from './draw';
import { listenToKeys } from './keyboard';
import { usable } from './match';
import { listenToMouse, type Mouse } from './mouse';
import { place } from './place';
import type { Host, Row } from './types';

/** An open menu or submenu. */
export interface Level {
  readonly element: HTMLElement;
  readonly input: HTMLInputElement | null;
  readonly list: HTMLElement;
  /** The rows as they were last drawn. */
  rows: Row[];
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
  active: Active | null = null;
  #host: Host;
  #listeners = new AbortController();
  #mouse: Mouse | null = null;

  constructor(host: Host) {
    this.#host = host;
  }

  /** Whether a menu is on the page. It is not if the page removed it. */
  get isOpen(): boolean {
    return !!this.levels[0]?.element.isConnected;
  }

  open(x: number, y: number): void {
    current?.close();
    current = this;
    this.start = { x, y };
    this.#listeners = new AbortController();
    const { signal } = this.#listeners;
    document.addEventListener('mousedown', () => this.close(), { signal });
    window.addEventListener('scroll', () => this.close(), { signal });
    window.addEventListener('resize', () => this.close(), { signal });
    listenToKeys(this, signal);
    this.#mouse = listenToMouse(this, signal);
    this.#openLevel(null);
  }

  close(): void {
    if (!this.levels.length) return;
    this.#listeners.abort();
    this.closeFrom(0);
    current = null;
  }

  /** Closes this level and all deeper ones. */
  closeFrom(level: number): void {
    if (this.levels.length <= level) return;
    while (this.levels.length > level) {
      this.levels.pop()!.element.remove();
      this.#host.levelClosed?.(this.levels.length);
    }
    if (this.active && this.active.level >= level) this.active = null;
    if (level === 0) return;
    this.levels[level - 1]!.openPosition = -1;
    this.#mark();
    this.#mouse!.contentMoved();
  }

  /** Opens the submenu of a row. Nothing happens if it is already open. */
  openSubmenu(level: number, position: number): void {
    const parent = this.levels[level]!;
    if (parent.openPosition === position) return;
    this.closeFrom(level + 1);
    parent.openPosition = position;
    this.#openLevel(parent.rows[position]!);
  }

  highlight(level: number, position: number, by: Active['by']): void {
    this.active = { level, position, by };
    this.#mark();
  }

  clearHighlight(): void {
    this.active = null;
    this.#mark();
  }

  /** Scrolls the list of a level until the row is visible. Scrolling closes the submenu, as it does by mouse. */
  scrollToRow(index: number, position: number): void {
    const level = this.levels[index]!;
    const row = level.list.children[position]!.getBoundingClientRect();
    const list = level.list.getBoundingClientRect();
    const before = level.list.scrollTop;
    if (row.top < list.top) level.list.scrollTop += row.top - list.top;
    else if (row.bottom > list.bottom) level.list.scrollTop += row.bottom - list.bottom;

    if (level.list.scrollTop === before) return;
    // Browsers round the value, so it is read back. That is how the late scroll event is recognized.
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

  /** Where the row is that contains this element of the page, or `null` if none does. */
  locate(target: EventTarget | null): RowPlace | null {
    for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
      const level = this.levels.findIndex(({ list }) => list === element.parentElement);
      if (level !== -1) return { level, position: Array.from(element.parentElement!.children).indexOf(element) };
    }
    return null;
  }

  #mark(): void {
    this.levels.forEach(({ list, openPosition }, index) => {
      markRows(list, this.active?.level === index ? this.active.position : -1, openPosition, this.#host.classes);
    });
  }

  /** Opens the next level. `parent` is the row it belongs to. */
  #openLevel(parent: Row | null): void {
    const index = this.levels.length;
    const { classes } = this.#host;
    this.#host.levelOpened?.(index, parent);
    const elements = createLevel(classes, index === 0 ? this.#host.search() : null);
    const level: Level = { ...elements, rows: [], openPosition: -1, x: 0, y: 0, placed: false, scrollTop: 0 };
    this.levels.push(level);
    this.active = { level: index, position: -1, by: 'keyboard' };

    // The page doesn't see presses inside the menu. Pages open and close menus when they see one.
    level.element.addEventListener('mousedown', (event) => event.stopPropagation());
    level.element.addEventListener('contextmenu', (event) => {
      event.stopPropagation();
      // The menu of the browser stays available in the search box, because people paste there.
      if (event.target !== level.input) event.preventDefault();
    });
    level.element.addEventListener('click', (event) => {
      const row = this.locate(event.target);
      if (row) this.run(row.level, row.position);
    });
    level.list.addEventListener('scroll', () => this.#mouse!.listScrolled(level));

    document.body.append(level.element);
    level.rows = drawRows(level.list, this.#host.rows(index, parent), classes);
    place(this, this.#host, index, { x: true, y: true });
    this.#mark();
    this.#mouse!.contentMoved();
  }
}
