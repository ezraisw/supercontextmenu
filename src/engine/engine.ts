import { createLevel, drawRows } from './draw';
import { listenToKeys } from './keyboard';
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

/** The level the keyboard works in. Position -1 means that none of its rows is highlighted. */
export interface Active {
  level: number;
  position: number;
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
    while (this.levels.length > level) {
      this.levels.pop()!.element.remove();
      this.#host.levelClosed?.(this.levels.length);
    }
    if (this.active && this.active.level >= level) this.active = null;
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

    document.body.append(level.element);
    level.rows = drawRows(level.list, this.#host.rows(index, parent), classes);
    place(this, this.#host, index, { x: true, y: true });
  }
}
