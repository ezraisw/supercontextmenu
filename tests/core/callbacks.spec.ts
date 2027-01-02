import { expect, test, type MenuPage } from '../menu-page';

const button = '<button id="before" style="position:absolute;left:500px;top:300px">Before</button>';

/** Opens a menu that writes down what its functions see, with the focus on a button before. */
async function open(menu: MenuPage): Promise<void> {
  await menu.start({ body: button, at: null });
  await menu.page.evaluate(() => {
    document.getElementById('before')!.focus();
    const calls: string[] = ((window as any).calls = []);
    const say = (name: string) => {
      const focus = document.activeElement!;
      calls.push(`${name}, ${window.menu.isOpen ? 'open' : 'closed'}, focus ${focus.id === 'before' ? 'back' : focus.closest('.scm-menu') ? 'in the menu' : 'elsewhere'}`);
    };
    window.menu = new window.ContextMenu({
      items: [{ label: 'Run', action: () => say('action') }],
      onOpen: () => say('onOpen'),
      onClose: () => say('onClose'),
    });
    window.menu.open({ pageX: 100, pageY: 100 });
  });
}
const calls = (menu: MenuPage) => menu.page.evaluate(() => (window as any).calls as string[]);

test('onOpen runs when the menu has the focus, and onClose when the focus is back, before the action', async ({ menu }) => {
  await open(menu);
  await menu.row('Run').click();
  expect(await calls(menu)).toEqual([
    'onOpen, open, focus in the menu',
    'onClose, closed, focus back',
    'action, closed, focus back',
  ]);
});

const closing: Record<string, (menu: MenuPage) => Promise<unknown>> = {
  Escape: (menu) => menu.page.keyboard.press('Escape'),
  Tab: (menu) => menu.page.keyboard.press('Tab'),
  'a press outside': (menu) => menu.page.mouse.click(800, 500),
  'scrolling the page': (menu) => menu.page.evaluate(() => window.dispatchEvent(new Event('scroll'))),
  'resizing the window': (menu) => menu.page.setViewportSize({ width: 800, height: 500 }),
  'close()': (menu) => menu.page.evaluate(() => window.menu.close()),
  'destroy()': (menu) => menu.page.evaluate(() => window.menu.destroy()),
  'removing its element': (menu) => menu.page.evaluate(() => document.querySelector('.scm-menu')!.remove()),
  'hiding the page around it': (menu) => menu.page.evaluate(() => (document.body.style.display = 'none')),
};
for (const [name, close] of Object.entries(closing)) {
  test(`onClose runs once after ${name}`, async ({ menu }) => {
    await open(menu);
    await close(menu);
    const closes = async () => (await calls(menu)).filter((call) => call.startsWith('onClose, closed')).length;
    await expect.poll(closes).toBe(1);
    await menu.page.evaluate(() => window.menu.close());
    expect(await closes()).toBe(1);
  });
}

test('if a menu replaces another one, the old one is finished first', async ({ menu }) => {
  await menu.start({ at: null });
  const calls = await menu.page.evaluate(() => {
    const calls: string[] = [];
    const [a, b] = ['a', 'b'].map(
      (name) =>
        new window.ContextMenu({
          items: [{ label: name, icon: name }],
          renderIcon: () => {
            calls.push(`${name} draw`);
            return () => void calls.push(`${name} clean`);
          },
          onOpen: () => void calls.push(`${name} open`),
          onClose: () => void calls.push(`${name} close`),
        }),
    );
    const at = { pageX: 50, pageY: 50 };
    a!.open(at);
    b!.open(at);
    b!.open(at);
    return calls;
  });
  expect(calls).toEqual([
    ...['a draw', 'a open', 'a clean', 'a close', 'b draw', 'b open'],
    ...['b clean', 'b close', 'b draw', 'b open'],
  ]);
});

test('the functions see a complete menu', async ({ menu }) => {
  await menu.start({ at: null });
  const seen = await menu.page.evaluate(() => {
    const seen = new Set<string>();
    const look = () => {
      const list = document.querySelector('.scm-list')!;
      seen.add(`${Array.from(list.children, (row) => row.textContent).join('|')}, open ${menu.isOpen}, placed ${list.getBoundingClientRect().left === 50}`);
    };
    const menu = new window.ContextMenu({
      items: [1, 2, 3].map((icon) => ({ label: `Row ${icon}`, icon })),
      renderIcon: look,
      onOpen: look,
    });
    menu.open({ pageX: 50, pageY: 50 });
    return [...seen];
  });
  expect(seen).toEqual(['Row 1|Row 2|Row 3, open true, placed true']);
});

test('when a key opens or closes a submenu, the functions see the focus and the highlight where they belong', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.evaluate(() => {
    const say = (name: string) => {
      const level = Array.from(document.querySelectorAll('.scm-list')).indexOf(document.activeElement!);
      const highlighted = document.querySelector('.scm-active')?.textContent ?? 'nothing';
      window.log.push({ label: `${name}, focus in level ${level}, ${highlighted} highlighted`, levels: 0 });
    };
    window.menu = new window.ContextMenu({
      items: [{ label: 'More', items: [{ label: 'Inside', icon: 1 }] }],
      renderIcon: () => {
        say('draw');
        return () => say('clean');
      },
    });
    window.menu.open({ pageX: 50, pageY: 50 });
  });
  for (const key of ['ArrowDown', 'ArrowRight', 'ArrowLeft']) await menu.page.keyboard.press(key);
  expect((await menu.log()).map((entry) => entry.label)).toEqual([
    'draw, focus in level 1, nothing highlighted',
    'clean, focus in level 0, More highlighted',
  ]);
});

test('when scrolling closes a submenu, the cleanup sees the new row highlighted', async ({ menu }) => {
  await menu.start({ at: null });
  await menu.page.evaluate(() => {
    const items = Array.from({ length: 60 }, (_, i) => ({ label: `Row ${i}`, ...(i === 1 && { items: [{ label: 'Inside', icon: 1 }] }) }));
    window.menu = new window.ContextMenu({
      items,
      renderIcon: () => () => window.log.push({ label: document.querySelector('.scm-active')?.textContent ?? 'nothing', levels: 0 }),
    });
    window.menu.open({ pageX: 50, pageY: 20 });
  });
  await menu.row('Row 1').hover();
  const row = (await menu.row('Row 1').boundingBox())!;
  await menu.list(0).evaluate((list, height) => (list.scrollTop = height * 10), row.height);
  await expect.poll(async () => (await menu.log()).map((entry) => entry.label)).toEqual(['Row 11']);
});

test('renderIcon can change the menu while it opens', async ({ menu }) => {
  // Code that draws an icon can run other code of the page that was waiting, and that may set the items.
  await menu.start({ at: null });
  const result = await menu.page.evaluate(() => {
    let waiting = true;
    const items = (name: string) => [{ label: `Open ${name}`, icon: 1 }, { label: `Delete ${name}`, icon: 2 }];
    const menu = new window.ContextMenu({
      items: items('old'),
      renderIcon: (element, icon) => {
        if (waiting) {
          waiting = false;
          menu.setItems(items('new'));
        }
        element.textContent = String(icon);
      },
    });
    const shown = () => Array.from(document.querySelectorAll('.scm-list > *'), (row) => row.textContent);
    menu.open({ pageX: 50, pageY: 50 });
    return shown();
  });
  expect(result).toEqual(['1Open new', '2Delete new']);
  expect(menu.errors).toBe(0);
});

test('renderIcon can close the menu', async ({ menu }) => {
  await menu.start({ at: null });
  const calls = await menu.page.evaluate(() => {
    const calls: string[] = [];
    const menu = new window.ContextMenu({
      items: [{ label: 'A', icon: 1 }, { label: 'B', icon: 2 }],
      renderIcon: (_element, icon) => {
        calls.push(`draw ${icon}`);
        menu.close();
        return () => void calls.push(`clean ${icon}`);
      },
      onOpen: () => void calls.push('open'),
      onClose: () => void calls.push('close'),
    });
    menu.open({ pageX: 50, pageY: 50 });
    return [...calls, `menus ${document.querySelectorAll('.scm-menu').length}`];
  });
  // The page never heard that the menu is open, so it doesn't hear that it closed either.
  expect(calls).toEqual(['draw 1', 'clean 1', 'menus 0']);
});

test('if onClose opens another menu, only that one is open', async ({ menu }) => {
  await menu.start({ at: null });
  const result = await menu.page.evaluate(() => {
    const calls: string[] = [];
    const at = { pageX: 50, pageY: 50 };
    const make = (name: string, onClose = () => {}) =>
      new window.ContextMenu({
        items: [{ label: name }],
        onOpen: () => void calls.push(`${name} open`),
        onClose: () => {
          calls.push(`${name} close`);
          onClose();
        },
      });
    const third = make('third');
    const first = make('first', () => third.open(at));
    first.open(at);
    make('second').open(at);
    return { calls, shown: Array.from(document.querySelectorAll('.scm-menu'), (menu) => menu.textContent), open: third.isOpen };
  });
  expect(result).toEqual({ calls: ['first open', 'first close', 'third open'], shown: ['third'], open: true });
});

test('onClose can open the same menu again', async ({ menu }) => {
  await menu.start({ at: null });
  const result = await menu.page.evaluate(() => {
    const calls: string[] = [];
    let again = true;
    const menu = new window.ContextMenu({
      items: [{ label: 'A' }],
      onOpen: () => void calls.push('open'),
      onClose: () => {
        calls.push('close');
        if (again) {
          again = false;
          menu.open({ pageX: 300, pageY: 50 });
        }
      },
    });
    menu.open({ pageX: 50, pageY: 50 });
    menu.open({ pageX: 150, pageY: 50 });
    return { calls, menus: document.querySelectorAll('.scm-menu').length, isOpen: menu.isOpen };
  });
  expect(result).toEqual({ calls: ['open', 'close', 'open'], menus: 1, isOpen: true });
  expect((await menu.box(0)).x).toBe(300);
});

test('errors in the functions are reported, and everything else goes on', async ({ menu }) => {
  await menu.start({ body: button, at: null });
  const messages: string[] = [];
  menu.page.on('pageerror', (error) => messages.push(error.message));
  await menu.page.evaluate(() => {
    document.getElementById('before')!.focus();
    const fail = (name: string) => {
      throw new Error(name);
    };
    window.menu = new window.ContextMenu({
      items: [
        { id: 'a', label: 'A', icon: 'draw' },
        { id: 'b', label: 'B', icon: 'clean' },
        { label: 'Run', icon: 'fine', action: () => window.log.push({ label: 'ran', levels: 0 }) },
      ],
      renderIcon: (element, icon) => {
        if (icon === 'draw') fail('renderIcon');
        element.textContent = icon;
        return () => {
          if (icon === 'clean') fail('cleanup');
          else window.log.push({ label: 'cleaned', levels: 0 });
        };
      },
      onOpen: () => fail('onOpen'),
      onClose: () => fail('onClose'),
    });
    window.menu.open({ pageX: 100, pageY: 100 });
    window.menu.update('a', { label: 'Changed' });
  });
  expect((await menu.state()).levels).toEqual(['Changed|cleanB|fineRun']);
  await menu.page.locator('.scm-item', { hasText: 'Run' }).click();
  expect((await menu.log()).map((entry) => entry.label)).toEqual(['cleaned', 'ran']);
  await expect(menu.page.locator('#before')).toBeFocused();
  await expect.poll(() => messages).toEqual(['renderIcon', 'onOpen', 'cleanup', 'onClose']);
});

test('a menu that the page opens for a focus event does not stay open beside another one', async ({ menu }) => {
  await menu.start({ body: button, at: null });
  const result = await menu.page.evaluate(() => {
    const before = document.getElementById('before')!;
    before.focus();
    const at = { pageX: 50, pageY: 50 };
    const [first, second] = ['first', 'second'].map((label) => new window.ContextMenu({ items: [{ label }] }));
    first!.open(at);
    // The second menu closes the first one, and that gives the focus back.
    before.addEventListener('focus', () => first!.open(at), { once: true });
    second!.open(at);
    const shown = Array.from(document.querySelectorAll('.scm-menu'), (menu) => menu.textContent);
    second!.close();
    return { shown, open: first!.isOpen, focus: document.activeElement!.id };
  });
  expect(result).toEqual({ shown: ['second'], open: false, focus: 'before' });
});

test('calls in any order, also from inside the functions, leave everything in order', async ({ menu }) => {
  await menu.start({ at: null });
  const result = await menu.page.evaluate(() => {
    const problems = new Set<string>();
    let inside = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const problem = (text: string) => problems.add(`${text} (seed ${seed})`);
      let state = (seed * 2654435761) % 4294967296;
      const random = (limit: number) => {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return Math.floor((state / 4294967296) * limit);
      };
      /** How many calls may still come from inside. */
      let left = 0;
      /** Elements whose icon still has to be cleaned up. */
      const dirty = new Set<HTMLElement>();
      /** Elements that nobody cleans up, so they must not be used again. */
      const used = new Set<HTMLElement>();
      const told = [false, false, false];
      const item = (id: string) => ({ id, label: `Label ${random(9)}`, icon: random(4) ? random(3) : undefined });
      const items = () =>
        Array.from({ length: 1 + random(4) }, (_, i) => (random(3) ? item(`${i}`) : { ...item(`${i}`), items: [item(`${i} inside`)] }));

      const call = () => {
        const menu = menus[random(3)]!;
        const first = menu.items[0];
        const calls = [
          () => menu.open({ pageX: 20 + random(200), pageY: 20 + random(200) }),
          () => menu.close(),
          () => menu.setItems(items()),
          () => menu.setOptions({ autoClose: !random(2), items: items() }),
          () => menu.add({ label: 'New', icon: random(3) }),
          () => first && menu.update(first, { icon: random(3), label: `Update ${random(9)}` }),
          () => first && menu.items[1] && menu.remove(first),
          () => {
            const row = document.querySelector('.scm-parent');
            const box = row?.getBoundingClientRect();
            if (box) row!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: box.x + random(9), clientY: box.y + 3 }));
          },
        ];
        // Opening is more likely, because closed menus don't do much.
        calls[random(3) ? random(calls.length) : 0]!();
      };
      const callFromInside = () => {
        if (left === 0 || random(4)) return;
        left--;
        inside++;
        call();
      };
      const menus = told.map(
        (_, number) =>
          new window.ContextMenu({
            items: items(),
            renderIcon: (element, icon) => {
              if (dirty.has(element)) problem('an icon was drawn again without its cleanup');
              if (used.has(element)) problem('an element without a cleanup was used again');
              const cleans = icon !== number;
              (cleans ? dirty : used).add(element);
              element.textContent = String(icon);
              callFromInside();
              if (!cleans) return;
              return () => {
                if (!dirty.delete(element)) problem('a cleanup ran twice');
                callFromInside();
              };
            },
            onOpen: () => {
              if (told[number]) problem('onOpen ran twice');
              told[number] = true;
              callFromInside();
            },
            onClose: () => {
              if (!told[number]) problem('onClose ran without onOpen');
              told[number] = false;
              callFromInside();
            },
          }),
      );

      for (let step = 0; step < 12; step++) {
        left = 6;
        try {
          call();
        } catch (error) {
          problem(String(error));
        }
        const open = menus.filter((menu) => menu.isOpen);
        if (open.length > 1) problem('two menus are open');
        if (!open.length && document.querySelector('.scm-menu')) problem('a level was left behind');
        if (menus.some((menu, number) => menu.isOpen !== told[number])) problem('the page was told something else');
        let level = open[0]?.items;
        for (const list of document.querySelectorAll('.scm-list')) {
          const shown = Array.from(list.children, (row) => row.textContent).join();
          const wanted = level?.map((item) => `${item.icon ?? ''}${item.label}`).join();
          if (shown !== wanted) problem(`shows ${shown} and not ${wanted}`);
          level = level?.[Array.from(list.children).findIndex((row) => row.classList.contains('scm-open'))]?.items;
        }
      }
      left = 0;
      for (const menu of menus) menu.close();
      if (told.includes(true)) problem('onClose is missing');
      if (dirty.size) problem('a cleanup is missing');
    }
    return { problems: [...problems].slice(0, 5), enough: inside > 1000 };
  });
  expect(result).toEqual({ problems: [], enough: true });
  expect(menu.errors).toBe(0);
});
