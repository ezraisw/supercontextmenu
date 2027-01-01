import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { ContextMenu } from '../src/supercontextmenu';

/** What a test runs against. */
export type Target = 'old' | 'superCm' | 'ContextMenu';

export interface Option {
  /** For `ContextMenu` only. */
  id?: string;
  label?: unknown;
  html?: boolean;
  icon?: string;
  /** `true` writes to the log. The object form opens another menu instead. */
  action?: boolean | { open: Option[]; at: [number, number] };
  submenu?: Option[];
  disabled?: boolean;
  separator?: unknown;
}

export interface Start {
  options?: Option[];
  /** Properties of `superCm.settings`. */
  settings?: Record<string, unknown>;
  /** Where to right-click. `null` opens nothing. */
  at?: [number, number] | null;
  css?: string;
  body?: string;
  lineHeight?: string;
  /** The new script with the old stylesheet. */
  oldStylesheet?: boolean;
  /** For the old code, the page listens without jQuery. */
  native?: boolean;
  /** For the new superCm, the page also loads jQuery and listens with it. */
  jquery?: boolean;
  /** The page has no doctype, like many old ones. Not for `ContextMenu`. */
  noDoctype?: boolean;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export const LONG_LABEL = 'A very long label that only shows up in the search results';

export const nested = (): Option[] => [
  { label: 'Add', action: true },
  { label: 'More', submenu: [{ label: 'Sub one', action: true }, { label: 'Sub two', action: true }] },
  { separator: true },
  { label: 'Off', disabled: true, action: true },
  { label: 'Last', action: true },
];

export const rows = (count: number): Option[] => Array.from({ length: count }, (_, i) => ({ label: `Row ${i}` }));

/** Apples at every depth, for searching. */
export const fruit = (): Option[] => [
  { label: 'Apple', disabled: true },
  { icon: 'fa', submenu: [{ label: 'Apple deep' }] },
  {
    label: 'Group',
    submenu: [{ label: 'apple in group', action: true }, { label: 'Apple parent', submenu: [{ label: 'apple child' }] }],
  },
  { label: 'APPLE last', action: true },
];

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const jqueryFile = createRequire(import.meta.url).resolve('jquery');

/** Names that the helper needs to read a menu from the page. */
interface Names {
  menu: string;
  search: string;
  list: string;
  active: string;
  open: string;
}

const oldNames: Names = {
  menu: 'context-menu',
  search: 'context-menu-search',
  list: 'context-menu-options',
  active: 'active',
  open: 'active-submenu',
};

const newNames: Names = {
  menu: 'scm-menu',
  search: 'scm-search',
  list: 'scm-list',
  active: 'scm-active',
  open: 'scm-open',
};

// The page's side of the tests. Everything a test page defines is in these globals.
declare global {
  interface Window {
    superCm: any;
    ContextMenu: typeof ContextMenu;
    /** The last `ContextMenu` that the page opened. */
    menu: ContextMenu<any>;
    jQuery: any;
    options: any[];
    log: { label: string; levels: number }[];
    opened: number;
    openMenu(options: any[], event: { pageX: number; pageY: number }): void;
  }
}

/**
 * Waits until the page was drawn. On a slow computer, WebKit can send the `resize` event of a new page much later than
 * its content, and that event closes a menu that is already open. Browsers send it before they draw.
 */
export async function untilDrawn(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

export class MenuPage {
  /** How many errors the page threw so far. */
  errors = 0;
  private readonly names: Names;

  constructor(
    readonly page: Page,
    private readonly target: Target,
    private readonly browserName: string,
  ) {
    this.names = target === 'ContextMenu' ? newNames : oldNames;
    page.on('pageerror', () => this.errors++);
  }

  get input(): Locator {
    return this.page.locator(`.${this.names.search} > input`);
  }

  async start(start: Start = {}): Promise<void> {
    const { options = nested(), settings = {}, at = [120, 80], native = false } = start;
    const style = `body{margin:0;font:16px/${start.lineHeight ?? '20px'} sans-serif}${start.css ?? ''}`;
    if (this.target === 'ContextMenu') {
      await this.page.goto('/tests/pages/core.html');
      await this.page.addStyleTag({ content: style });
      await this.page.evaluate((body) => document.body.insertAdjacentHTML('beforeend', body), start.body ?? '');
    } else {
      await this.page.setContent(`${start.noDoctype ? '' : '<!doctype html>'}<style>${style}</style>${start.body ?? ''}`);
      const old = this.target === 'old';
      if (old || start.jquery) await this.page.addScriptTag({ path: jqueryFile });
      await this.page.addStyleTag({
        path: file(old || start.oldStylesheet ? './legacy/context-menu.min.css' : '../dist/context-menu.min.css'),
      });
      await this.page.addScriptTag({ path: file(old ? './legacy/context-menu.js' : '../dist/context-menu.min.js') });
    }

    await this.page.evaluate(
      ({ options, settings, native, menuClass, target }) => {
        const levels = () => document.querySelectorAll(`.${menuClass}`).length;
        const wire = (option: any) => {
          const { action } = option;
          if (action === true) {
            option.action = () => window.log.push({ label: String(option.label), levels: levels() });
          } else if (action) {
            action.open.forEach(wire);
            option.action = () => window.openMenu(action.open, { pageX: action.at[0], pageY: action.at[1] });
          }
          option.submenu?.forEach(wire);
        };
        options.forEach(wire);
        window.options = options;
        window.log = [];
        window.opened = 0;
        if (target === 'ContextMenu') {
          const { searchBar, searchBarPlaceholder, autoClose, minWidth, maxHeight } = settings as any;
          const root = document.documentElement.style;
          if (minWidth) root.setProperty('--scm-min-width', `${minWidth}px`);
          if (maxHeight) root.setProperty('--scm-max-height', `${maxHeight}px`);
          const toItem = ({ submenu, ...rest }: any): any => (submenu ? { ...rest, items: submenu.map(toItem) } : rest);
          window.openMenu = (options, event) => {
            window.menu = new window.ContextMenu({
              items: options.map(toItem),
              search: searchBar && searchBarPlaceholder ? { placeholder: searchBarPlaceholder } : !!searchBar,
              autoClose: !!autoClose,
            });
            window.menu.open(event);
          };
        } else {
          window.openMenu = (options, event) => window.superCm.createMenu(options, event);
          Object.assign(window.superCm.settings, settings);
        }

        const listener = (event: any) => {
          event.preventDefault();
          window.opened++;
          window.openMenu(window.options, event);
        };
        if (native || !window.jQuery) document.addEventListener('contextmenu', listener);
        else window.jQuery(document).on('contextmenu', listener);
      },
      { options: options as any[], settings, native, menuClass: this.names.menu, target: this.target },
    );
    await untilDrawn(this.page);
    if (at) await this.openAt(...at);
  }

  async openAt(x: number, y: number): Promise<void> {
    await this.page.mouse.click(x, y, { button: 'right' });
  }

  /** The first row with exactly this text. */
  row(label: string): Locator {
    const row = this.page.locator(`.${this.names.list} > *`).filter({ has: this.page.getByText(label, { exact: true }) }).first();
    // Before a click, Playwright waits until an element is enabled. Tests click disabled rows on purpose.
    const click = row.click.bind(row);
    row.click = async (options) => click({ force: (await row.getAttribute('aria-disabled')) === 'true', ...options });
    return row;
  }

  list(level: number): Locator {
    return this.page.locator(`.${this.names.list}`).nth(level);
  }

  rows(level: number): Locator {
    return this.list(level).locator('> *');
  }

  /** The position of the highlighted row in its level, or -1. */
  activePosition(): Promise<number> {
    return this.page.evaluate((active) => {
      const row = document.querySelector(`.${active}`);
      return row ? Array.from(row.parentElement!.children).indexOf(row) : -1;
    }, this.names.active);
  }

  /** The rows of each open level, and the highlighted rows and the rows with an open submenu. */
  state(): Promise<{ levels: string[]; active: string; open: string }> {
    return this.page.evaluate((names) => {
      const texts = (selector: string, root: ParentNode = document) =>
        Array.from(root.querySelectorAll(selector), (element) => element.textContent || '-');
      return {
        levels: Array.from(document.querySelectorAll(`.${names.menu}`), (menu) => texts(`.${names.list} > *`, menu).join('|')),
        active: texts(`.${names.active}`).join(),
        open: texts(`.${names.open}`).join(),
      };
    }, this.names);
  }

  async box(level: number): Promise<Box> {
    return this.page.locator(`.${this.names.menu}`).nth(level).evaluate((element) => {
      const { x, y, width, height, right, bottom } = element.getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    });
  }

  /** The actions that ran, with the number of levels that were open at that moment. */
  log(): Promise<{ label: string; levels: number }[]> {
    return this.page.evaluate(() => window.log);
  }

  isOpen(): Promise<boolean> {
    return this.page.evaluate(() => (window.superCm ? window.superCm.isOpen() : !!window.menu?.isOpen));
  }

  /** The exact result for the old code, or the one for the new code. WebKit can have its own old result. */
  both<T>(old: T, now: T, oldInWebKit: T = old): T {
    if (this.target !== 'old') return now;
    return this.browserName === 'webkit' ? oldInWebKit : old;
  }
}

export const test = base.extend<{ target: Target; menu: MenuPage }>({
  target: ['old', { option: true }],
  menu: async ({ page, target, browserName }, use) => {
    await use(new MenuPage(page, target, browserName));
  },
});

export { expect };
