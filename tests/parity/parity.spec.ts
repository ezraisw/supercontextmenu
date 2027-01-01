import { expect, test, type Browser } from '@playwright/test';
import { MenuPage, nested, rows, type Option, type Start, type Target } from '../menu-page';

// Opens the same menu with the old code and with the new superCm, and compares the two pictures. States that a
// fixed bug affects are left out.

const icons = '.fa-plus::before{content:"+"}';

/** Page CSS that an existing user could have written against the classes and elements of the old version. */
const pageCss = `
  * { letter-spacing: 0.2px; }
  input[type=text] { height: 44px; }
  @keyframes pop { from { transform: scale(0.5); } }
  .context-menu { border-radius: 8px; font-family: serif; margin: 3px 0 0 5px; min-width: 130px; animation: pop 0.1s; }
  .context-menu-options > div { padding-left: 24px; }
  .context-menu-option:nth-child(odd) { background: #FAFAFA; }
  .context-menu-option.active { background: gold; }
  .context-menu-search > input { border-radius: 10px; }
  .context-menu-submenu::after { right: 16px; }
  .option-text { text-decoration: underline; }
`;

interface State {
  start: Start;
  then?(menu: MenuPage): Promise<void>;
}

const withIcons = (): Option[] => nested().map((option) => (option.separator ? option : { ...option, icon: 'fa fa-plus' }));
const deep = (): Option[] => [
  { label: 'One' },
  { label: 'Two', submenu: [{ label: 'Three' }, { label: 'Four', submenu: [{ label: 'Five' }, { label: 'Six' }] }] },
];
const hover = (...labels: string[]) => async (menu: MenuPage) => {
  for (const label of labels) await menu.row(label).hover();
};

const states: Record<string, State> = {
  plain: { start: { options: withIcons() } },
  highlighted: { start: { options: withIcons() }, then: hover('Add') },
  submenu: { start: {}, then: hover('More') },
  'inside the submenu': { start: {}, then: hover('More', 'Sub two') },
  'three levels': { start: { options: deep() }, then: hover('Two', 'Four', 'Six') },
  'search box': { start: { settings: { searchBar: true } } },
  empty: { start: { options: [] } },
  corner: { start: { at: [890, 590] }, then: hover('More') },
  // The old code highlights the row under the mouse while opening. That is part of bug 20.
  'long list': { start: { options: rows(60) }, then: (menu) => menu.page.mouse.move(700, 500) },
  settings: { start: { settings: { minWidth: 300, maxHeight: 120 } } },
};

const styles: Record<string, { before?: string; after?: string; oldStylesheet?: boolean }> = {
  'default look': {},
  'page CSS after the stylesheet': { after: pageCss },
  'page CSS before the stylesheet': { before: pageCss },
  'old stylesheet': { oldStylesheet: true },
};

// A fresh Firefox loads the font with the arrow only after it was needed once, so the first picture lacked it.
test.beforeAll(async ({ browser }) => {
  const context = await newContext(browser);
  const page = await context.newPage();
  await page.setContent('<!doctype html><p style="font:8pt sans-serif">\u25B6<p style="font:8pt serif">\u25B6');
  await page.screenshot();
  await page.waitForTimeout(500);
  await context.close();
});

for (const [styleName, style] of Object.entries(styles)) {
  for (const [stateName, state] of Object.entries(states)) {
    test(`${stateName}, ${styleName}`, async ({ browser, browserName }, testInfo) => {
      const picture = async (target: Target) => {
        // One context per page. Two pages in one context disturb each other's hovering in Firefox.
        const context = await newContext(browser);
        const menu = new MenuPage(await context.newPage(), target, browserName);
        await menu.start({
          lineHeight: '20.3px', // rows get a fractional height
          ...state.start,
          css: icons + (style.before ?? ''),
          oldStylesheet: style.oldStylesheet,
          at: null,
        });
        if (style.after) await menu.page.addStyleTag({ content: style.after });
        await menu.openAt(...(state.start.at ?? [120, 80]));
        await state.then?.(menu);
        const image = await menu.page.screenshot({ animations: 'disabled' });
        await context.close();
        return image;
      };

      // Under load, Chromium sometimes draws a few pixels of overlapping shadows one shade lighter, and then even the
      // old version differs from itself. A real difference is there every time.
      let same = false;
      for (let attempt = 1; attempt <= 3 && !same; attempt++) {
        const old = await picture('old');
        const now = await picture('superCm');
        same = old.equals(now);
        if (!same) await testInfo.attach('old', { body: old, contentType: 'image/png' });
        if (!same) await testInfo.attach('new', { body: now, contentType: 'image/png' });
      }
      expect(same, 'both versions look the same').toBe(true);
    });
  }
}

test('the pictures show a menu', async ({ browser, browserName }) => {
  const context = await newContext(browser);
  const menu = new MenuPage(await context.newPage(), 'superCm', browserName);
  await menu.start({ at: null });
  const empty = await menu.page.screenshot({ animations: 'disabled' });
  await menu.openAt(120, 80);
  expect((await menu.page.screenshot({ animations: 'disabled' })).equals(empty)).toBe(false);
  await context.close();
});

function newContext(browser: Browser) {
  return browser.newContext({ viewport: { width: 900, height: 600 } });
}
