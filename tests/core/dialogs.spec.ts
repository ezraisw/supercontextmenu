import { expect, test, type MenuPage } from '../menu-page';

/** An area that opens the menu, in different places that the browser shows on top of the page. */
const area = '<div id="area" style="height:60px;background:#eee">Area</div>';
const box = 'width:150px;height:80px;margin:0;padding:10px;overflow:hidden;left:300px;top:200px;right:auto;bottom:auto';
const places = {
  dialog: `<dialog id="place" style="${box}">${area}</dialog>`,
  popover: `<div id="place" popover style="${box}">${area}</div>`,
  // A dialog can also be made of other elements. The page around this one gets no mouse events.
  custom: `<style>body{pointer-events:none}</style><div id="place" style="position:fixed;pointer-events:auto;transform:translate(0);${box}">${area}</div>`,
  page: area,
};

/** Shows a place and right-clicks the area in it, 20 pixels from its corner. */
async function open(menu: MenuPage, place: keyof typeof places, options = ''): Promise<void> {
  await prepare(menu, place, options);
  await rightClick(menu);
}

async function prepare(menu: MenuPage, place: keyof typeof places, options = ''): Promise<void> {
  await menu.start({ body: places[place], at: null });
  await menu.page.evaluate(
    ({ place, options }) => {
      window.menu = new window.ContextMenu({
        items: [
          { label: 'Run', action: () => window.log.push({ label: 'run', levels: 0 }) },
          { label: 'More', items: [{ label: 'Inside', action: () => window.log.push({ label: 'inside', levels: 0 }) }] },
        ],
        onClose: () => window.log.push({ label: 'closed', levels: 0 }),
        // eslint-disable-next-line no-eval
        ...(0, eval)(`({${options}})`),
      });
      document.getElementById('area')!.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        // The page has a menu of its own.
        event.stopPropagation();
        window.menu.open(event);
      });
      const element = document.getElementById('place');
      if (place === 'dialog') (element as HTMLDialogElement).showModal();
      if (place === 'popover') element!.showPopover();
    },
    { place, options },
  );
}

async function rightClick(menu: MenuPage): Promise<void> {
  await menu.page.locator('#area').click({ button: 'right', position: { x: 20, y: 20 } });
}

const labels = async (menu: MenuPage) => (await menu.log()).map((entry) => entry.label);
const menus = (menu: MenuPage) => menu.page.locator('.scm-menu');
/** What contains the menus. */
const parents = (menu: MenuPage) => menus(menu).evaluateAll((all) => all.map((element) => element.parentElement!.id || element.parentElement!.tagName));

const container = "container: () => document.getElementById('place')";
const inside = [['dialog', '', 'a modal dialog'], ['popover', '', 'a popover'], ['custom', container, 'a dialog made of other elements']] as const;
for (const [place, options, name] of inside) {
  test(`the menu works inside ${name}, which doesn't cut it off`, async ({ menu }) => {
    await open(menu, place, options);
    expect(await parents(menu)).toEqual(['place']);
    const areaBox = (await menu.page.locator('#area').boundingBox())!;
    const first = await menu.box(0);
    expect(first.x).toBeCloseTo(areaBox.x + 20, 0);
    expect(first.y).toBeCloseTo(areaBox.y + 20, 0);
    // The submenu is beside it, and outside of the place.
    await menu.row('More').hover();
    expect((await menu.box(1)).x).toBeCloseTo(first.right, 0);
    await menu.row('Inside').click();
    expect(await labels(menu)).toEqual(['closed', 'inside']);
    await expect(menu.page.locator('#area')).toBeVisible();
  });
}

for (const [selector, name, parent] of [['#place', 'an element', 'place'], ['html', 'the whole page', 'BODY']] as const) {
  test(`the menu works if ${name} is shown fullscreen`, async ({ menu }) => {
    await menu.start({ body: `<div id="place">${area}</div>`, at: null });
    await menu.page.evaluate((selector) => {
      window.menu = new window.ContextMenu({ items: [{ label: 'Run', action: () => window.log.push({ label: 'run', levels: 0 }) }] });
      document.getElementById('area')!.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();
        window.menu.open(event);
      });
      document.getElementById('area')!.addEventListener('click', () => {
        document.querySelector(selector)!.requestFullscreen().then(
          () => (document.title = 'fullscreen'),
          () => (document.title = 'refused'),
        );
      });
    }, selector);
    await menu.page.locator('#area').click();
    await expect.poll(() => menu.page.title()).toMatch(/fullscreen|refused/);
    test.skip((await menu.page.title()) === 'refused', 'This browser has no fullscreen without a window');
    // Going fullscreen sends a resize event, which closes menus.
    await menu.page.waitForTimeout(300);
    await rightClick(menu);
    expect(await parents(menu)).toEqual([parent]);
    await menu.row('Run').click();
    expect(await labels(menu)).toEqual(['run']);
  });
}

test('the event tells where the menu belongs, even if the focus is elsewhere', async ({ menu }) => {
  await prepare(menu, 'popover');
  await menu.page.evaluate(() => {
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    document.getElementById('area')!.dispatchEvent(new MouseEvent('contextmenu', { clientX: 320, clientY: 220, bubbles: true }));
  });
  expect(await parents(menu)).toEqual(['place']);
});

test('inside a dialog, the menu opens at the pointer on any page', async ({ menu }) => {
  await prepare(menu, 'dialog');
  await menu.page.addStyleTag({ content: 'body{position:relative;margin:30px;height:3000px}' });
  await menu.page.evaluate(() => window.scrollTo(0, 400));
  const areaBox = (await menu.page.locator('#area').boundingBox())!;
  await rightClick(menu);
  const first = await menu.box(0);
  expect([first.x - areaBox.x, first.y - areaBox.y].map(Math.round)).toEqual([20, 20]);
});

test('container comes before the place that the menu finds by itself', async ({ menu }) => {
  await open(menu, 'dialog', "container: document.getElementById('area')");
  expect(await parents(menu)).toEqual(['area']);
});

test('container can be an element, and null means the usual place', async ({ menu }) => {
  await prepare(menu, 'custom');
  await menu.page.evaluate(() => window.menu.setOptions({ container: document.getElementById('place') }));
  await rightClick(menu);
  expect(await parents(menu)).toEqual(['place']);
  await menu.page.keyboard.press('Escape');
  await menu.page.evaluate(() => window.menu.setOptions({ container: () => null }));
  await rightClick(menu);
  expect(await parents(menu)).toEqual(['BODY']);
});

test('the dialog is also found from inside a shadow root', async ({ menu }) => {
  await prepare(menu, 'dialog');
  await menu.page.evaluate(() => {
    const host = document.getElementById('area')!;
    const inside = document.createElement('div');
    inside.style.height = '60px';
    host.attachShadow({ mode: 'open' }).append(inside);
    inside.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      window.menu.open(event);
    });
  });
  await rightClick(menu);
  expect(await parents(menu)).toEqual(['place']);
});

test('without an event, the dialog is found from the focus', async ({ menu }) => {
  await prepare(menu, 'dialog');
  await menu.page.evaluate(() => {
    const element = document.getElementById('area')!;
    element.tabIndex = -1;
    element.focus();
    window.menu.open({ pageX: 50, pageY: 50 });
  });
  expect(await parents(menu)).toEqual(['place']);
  expect(await menu.box(0)).toMatchObject({ x: 50, y: 50 });
});

// Each of these opens a menu while another one is open in the dialog, and has the focus.
const again: Record<string, (menu: MenuPage) => Promise<unknown>> = {
  'by an action, without an event': (menu) => menu.row('Again').click(),
  'without an event': (menu) => menu.page.evaluate(() => window.menu.open({ pageX: 50, pageY: 50 })),
  'with the event of a click on a row': async (menu) => {
    await menu.page.evaluate(() => document.addEventListener('click', (event) => window.menu.open(event)));
    await menu.row('Other').click();
  },
};
for (const [name, openAgain] of Object.entries(again)) {
  test(`a menu in a dialog can open again ${name}`, async ({ menu }) => {
    const action = '() => window.menu.open({ pageX: 50, pageY: 50 })';
    await open(menu, 'dialog', `autoClose: false, items: [{ label: 'Again', action: ${action} }, { label: 'Other', action: () => window.menu.close() }]`);
    await openAgain(menu);
    expect(await parents(menu)).toEqual(['place']);
    expect(menu.errors).toBe(0);
  });
}

for (const [place, options] of [['dialog', ''], ['popover', '']] as const) {
  test(`Escape closes the menu first, and the ${place} the next time`, async ({ menu }) => {
    await open(menu, place, options);
    const isShown = () => menu.page.locator('#area').isVisible();
    await menu.page.keyboard.press('Escape');
    await expect(menus(menu)).toHaveCount(0);
    expect(await isShown()).toBe(true);
    await menu.page.keyboard.press('Escape');
    await expect.poll(isShown).toBe(false);
  });
}

test('a dialog of the page that listens early can see that the menu used Escape', async ({ menu }) => {
  await prepare(menu, 'custom', container);
  await menu.page.evaluate(() => {
    const listener = (event: KeyboardEvent) => event.key === 'Escape' && window.log.push({ label: `used ${event.defaultPrevented}`, levels: 0 });
    document.addEventListener('keydown', listener, true);
  });
  await rightClick(menu);
  await menu.page.keyboard.press('Escape');
  await menu.page.keyboard.press('Escape');
  expect(await labels(menu)).toEqual(['closed', 'used true', 'used false']);
});

test('outside of dialogs, the page still sees keys before the menu does, and Escape unused', async ({ menu }) => {
  await prepare(menu, 'page');
  await menu.page.evaluate(() => {
    const listener = (event: KeyboardEvent) => window.log.push({ label: `${event.key}, open ${window.menu.isOpen}, used ${event.defaultPrevented}`, levels: 0 });
    document.addEventListener('keydown', listener, true);
    document.addEventListener('keydown', listener);
  });
  await rightClick(menu);
  await menu.page.keyboard.press('Escape');
  expect(await labels(menu)).toEqual(['Escape, open true, used false', 'closed', 'Escape, open false, used false']);
});

const ending: Record<string, () => void> = {
  closes: () => (document.getElementById('place') as HTMLDialogElement).close(),
  removes: () => document.getElementById('place')!.remove(),
  hides: () => (document.getElementById('place')!.style.display = 'none'),
};
for (const [name, end] of Object.entries(ending)) {
  test(`when the page ${name} the dialog, the menu closes`, async ({ menu }) => {
    await open(menu, 'dialog');
    await menu.page.evaluate(end);
    await expect.poll(() => labels(menu)).toEqual(['closed']);
    await expect(menus(menu)).toHaveCount(0);
    expect(await menu.isOpen()).toBe(false);
    for (const key of ['ArrowDown', 'Enter']) await menu.page.keyboard.press(key);
    expect(await labels(menu)).toEqual(['closed']);
  });
}

for (const place of ['dialog', 'popover'] as const) {
  test(`a ${place} that fades out takes the menu with it at once`, async ({ menu }) => {
    await prepare(menu, place);
    await menu.page.addStyleTag({
      content: '#place{transition:opacity 5s,display 5s allow-discrete,overlay 5s allow-discrete} #place:not([open],:popover-open){opacity:0}',
    });
    // Only newer browsers send this event for dialogs too.
    if (place === 'dialog') await menu.page.evaluate(() => window.addEventListener('toggle', (event) => event.stopImmediatePropagation(), true));
    await rightClick(menu);
    await expect(menus(menu)).toHaveCount(1);
    await menu.page.evaluate((place) => {
      const element = document.getElementById('place') as HTMLDialogElement;
      if (place === 'dialog') element.close();
      else element.hidePopover();
    }, place);
    await expect(menus(menu)).toHaveCount(0, { timeout: 1000 });
    expect(await labels(menu)).toEqual(['closed']);
  });
}

// None of these mean that the place is gone.
const misleading: Record<string, [place: 'dialog' | 'popover' | 'custom', run: () => void]> = {
  'something in the dialog sends a close event of its own': [
    'custom',
    () => {
      window.menu.open({ pageX: 320, pageY: 220, target: document.getElementById('area') });
      document.getElementById('area')!.dispatchEvent(new CustomEvent('close', { bubbles: true }));
    },
  ],
  'the dialog was closed and shown again right before': [
    'dialog',
    () => {
      const dialog = document.getElementById('place') as HTMLDialogElement;
      dialog.close();
      dialog.showModal();
      window.menu.open({ pageX: 320, pageY: 220, target: document.getElementById('area') });
    },
  ],
  'the popover was shown right before': [
    'popover',
    () => {
      const popover = document.getElementById('place')!;
      popover.hidePopover();
      popover.showPopover();
      window.menu.open({ pageX: 320, pageY: 220, target: document.getElementById('area') });
    },
  ],
};
for (const [name, [place, run]] of Object.entries(misleading)) {
  test(`the menu stays open if ${name}`, async ({ menu }) => {
    await prepare(menu, place, place === 'custom' ? container : '');
    await menu.page.evaluate(run);
    // The events of dialogs and popovers come late.
    await menu.page.waitForTimeout(200);
    expect(await parents(menu)).toEqual(['place']);
    expect(await labels(menu)).toEqual([]);
  });
}

test('if the container is not on the page, the menu goes to its usual place', async ({ menu }) => {
  await open(menu, 'page', "container: document.createElement('div')");
  expect(await parents(menu)).toEqual(['BODY']);
  await menu.row('Run').click();
  expect(await labels(menu)).toEqual(['closed', 'run']);
});

test('in a browser without popovers, the menu goes to its usual place', async ({ menu }) => {
  await prepare(menu, 'custom', container);
  await menu.page.evaluate(() => {
    delete (HTMLElement.prototype as any).showPopover;
    // Older browsers also don't know this selector.
    const { matches } = Element.prototype;
    (Element.prototype as any).matches = function (selector: string) {
      if (selector.includes(':popover-open')) throw new SyntaxError(selector);
      return matches.call(this, selector);
    };
  });
  await rightClick(menu);
  expect(await parents(menu)).toEqual(['BODY']);
  expect(menu.errors).toBe(0);
});

test('on the page itself, the menu is no popover', async ({ menu }) => {
  await open(menu, 'page');
  expect(await menus(menu).evaluate((element) => element.hasAttribute('popover'))).toBe(false);
});

test('the menu looks the same inside a dialog', async ({ menu }) => {
  const look = () =>
    menus(menu).evaluate((element) => {
      const style = getComputedStyle(element);
      const { width, height } = element.getBoundingClientRect();
      const names = ['backgroundColor', 'borderTopWidth', 'paddingTop', 'marginTop', 'overflow', 'position'] as const;
      return { width, height, ...Object.fromEntries(names.map((name) => [name, style[name]])) };
    });
  // The page can have its own style for menus.
  for (const css of ['.scm-menu{}', '.scm-menu{border:3px solid red;padding:5px}']) {
    await prepare(menu, 'page');
    await menu.page.addStyleTag({ content: css });
    await rightClick(menu);
    const onPage = await look();
    await prepare(menu, 'dialog');
    await menu.page.addStyleTag({ content: css });
    await rightClick(menu);
    expect(await look()).toEqual(onPage);
  }
});

for (const [name, css] of [
  ['centers all of its popovers', '[popover]{inset:0;margin:auto}'],
  ['gives all of its popovers a margin', '[popover]{margin:30px}'],
  ['is written from right to left', 'html{direction:rtl}'],
]) {
  test(`inside a dialog, the menu opens at the pointer on a page that ${name}`, async ({ menu }) => {
    await prepare(menu, 'dialog');
    await menu.page.addStyleTag({ content: css });
    const areaBox = (await menu.page.locator('#area').boundingBox())!;
    await rightClick(menu);
    const first = await menu.box(0);
    expect([first.x - areaBox.x, first.y - areaBox.y].map(Math.round)).toEqual([20, 20]);
  });
}
