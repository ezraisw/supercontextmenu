import { expect, test } from '../menu-page';

test.beforeEach(({ menu }) => menu.start({ at: null }));

test('renderIcon draws icons of any kind', async ({ menu }) => {
  const result = await menu.page.evaluate(() => {
    const menu = new window.ContextMenu({
      items: [{ label: 'A', icon: { name: 'star' } }, { label: 'B', icon: undefined }, { label: 'C', icon: null as any }, { label: 'D' }],
      renderIcon: (element, icon) => element.append(icon.name),
    });
    menu.open({ pageX: 50, pageY: 50 });
    // The icons are there as soon as open() returns.
    return Array.from(document.querySelectorAll('.scm-list > *'), (row) => {
      const icon = row.querySelector('.scm-icon');
      return icon && { text: icon.textContent, hidden: icon.getAttribute('aria-hidden'), isFirst: icon === row.firstChild };
    });
  });
  expect(result).toEqual([{ text: 'star', hidden: 'true', isFirst: true }, null, null, null]);
});

test('the icons of a submenu are drawn when the mouse opens it, and cleaned up when it leaves', async ({ menu }) => {
  await menu.page.evaluate(() => {
    const say = (label: string) => void window.log.push({ label, levels: 0 });
    window.menu = new window.ContextMenu({
      items: [{ label: 'First' }, { label: 'More', items: [{ label: 'Inside', icon: 'star' }] }],
      renderIcon: (_element, icon) => {
        say(`draw ${icon}`);
        return () => say(`clean ${icon}`);
      },
    });
    window.menu.open({ pageX: 50, pageY: 50 });
  });
  const labels = async () => (await menu.log()).map((entry) => entry.label);
  await menu.row('More').hover();
  expect(await labels()).toEqual(['draw star']);
  await menu.row('First').hover();
  expect(await labels()).toEqual(['draw star', 'clean star']);
});

test('an icon that changes before it was drawn is drawn only once', async ({ menu }) => {
  const draws = await menu.page.evaluate(() => {
    const draws: number[] = [];
    const menu = new window.ContextMenu({
      items: [{ id: 'a', label: 'A', icon: 1 }, { id: 'b', label: 'B', icon: 2 }],
      renderIcon: (_element, icon) => {
        draws.push(icon);
        // The other icon still waits at this point.
        if (icon === 1) menu.update('b', { icon: 3 });
        if (icon === 10) menu.update('b', { icon: 30 });
        return () => {};
      },
    });
    menu.open({ pageX: 50, pageY: 50 });
    // Now both have an element that is used again.
    menu.setItems([{ id: 'a', label: 'A', icon: 10 }, { id: 'b', label: 'B', icon: 20 }]);
    return draws;
  });
  expect(draws).toEqual([1, 3, 10, 30]);
});

test('an icon that its own cleanup changes is not drawn in between', async ({ menu }) => {
  const calls = await menu.page.evaluate(() => {
    const calls: string[] = [];
    const menu = new window.ContextMenu({
      items: [{ id: 'a', label: 'A', icon: 1 }],
      renderIcon: (_element, icon) => {
        calls.push(`draw ${icon}`);
        return () => {
          calls.push(`clean ${icon}`);
          if (icon === 1) menu.update('a', { icon: 3 });
        };
      },
    });
    menu.open({ pageX: 50, pageY: 50 });
    menu.update('a', { icon: 2 });
    return calls;
  });
  expect(calls).toEqual(['draw 1', 'clean 1', 'draw 3']);
});

test('a separator has no icon', async ({ menu }) => {
  const draws = await menu.page.evaluate(() => {
    let draws = 0;
    const items = [{ separator: true, icon: 'x' }] as any;
    new window.ContextMenu({ items, renderIcon: () => void draws++ }).open({ pageX: 50, pageY: 50 });
    return draws;
  });
  expect(draws).toBe(0);
  await expect(menu.page.locator('.scm-icon')).toHaveCount(0);
});

test('the height of a row does not depend on what is in its icon', async ({ menu }) => {
  const heights = await menu.page.evaluate(() => {
    const svg = (size: number) => `<svg width="${size}" height="${size}"></svg>`;
    const menu = new window.ContextMenu({
      items: ['', svg(16), svg(20), svg(24), 'text', '<b style="font-size:20px">b</b>'].map((icon) => ({ label: 'A', icon })),
      renderIcon: (element, icon) => void (element.innerHTML = icon),
    });
    menu.open({ pageX: 50, pageY: 50 });
    return Array.from(document.querySelectorAll('.scm-list > *'), (row) => row.getBoundingClientRect().height);
  });
  expect(heights).toHaveLength(6);
  expect(new Set(heights).size).toBe(1);
});

test('an icon is drawn again only if it is another value', async ({ menu }) => {
  const draws = await menu.page.evaluate(() => {
    const draws: string[] = [];
    const [star, moon] = [{ name: 'star' }, { name: 'moon' }];
    const menu = new window.ContextMenu({
      items: [{ id: 'a', label: 'A', icon: star }],
      renderIcon: (_element, icon) => void draws.push(icon.name),
    });
    menu.open({ pageX: 50, pageY: 50 });
    menu.update('a', { label: 'B' });
    menu.setItems([{ id: 'a', label: 'C', icon: star }]);
    draws.push('now');
    menu.update('a', { icon: moon });
    return draws;
  });
  expect(draws).toEqual(['star', 'now', 'moon']);
});

test('an icon keeps its element, and is not even moved if its row stays in place', async ({ menu }) => {
  const result = await menu.page.evaluate(() => {
    const menu = new window.ContextMenu({
      items: [{ id: 'a', label: 'A', icon: 1 }, { id: 'b', label: 'B', icon: 2 }],
      renderIcon: (element, icon) => element.append(String(icon)),
    });
    menu.open({ pageX: 50, pageY: 50 });
    const [a, b] = document.querySelectorAll('.scm-icon');
    const observer = new MutationObserver(() => {});
    observer.observe(document.querySelector('.scm-list')!, { childList: true, subtree: true });
    menu.update('a', { label: 'Changed' });
    // Moving an element would start its animations again.
    const touched = observer.takeRecords().flatMap((record) => [...record.addedNodes, ...record.removedNodes]);
    menu.add({ label: 'First' }, { before: 'a' });
    const rows = document.querySelectorAll('.scm-list > *');
    return { moved: touched.includes(a!), stays: [rows[1]!.firstChild === a, rows[2]!.firstChild === b] };
  });
  expect(result).toEqual({ moved: false, stays: [true, true] });
});

test('with a cleanup, renderIcon gets the same element again, and otherwise a new one', async ({ menu }) => {
  const result = await menu.page.evaluate(() => {
    const draw = (cleans: boolean) => {
      const elements: HTMLElement[] = [];
      const menu = new window.ContextMenu({
        items: [{ id: 'a', label: 'A', icon: 'one' }],
        renderIcon: (element, icon) => {
          elements.push(element);
          element.classList.add(icon);
          element.append(icon);
          if (cleans) return () => {};
        },
      });
      menu.open({ pageX: 50, pageY: 50 });
      menu.update('a', { icon: 'two' });
      const shown = document.querySelector('.scm-icon')!;
      return { same: elements[0] === elements[1], shown: shown === elements[1], text: shown.textContent, old: shown.classList.contains('one') };
    };
    return { withCleanup: draw(true), without: draw(false) };
  });
  // With a cleanup, the content is the business of whoever drew it.
  expect(result.withCleanup).toEqual({ same: true, shown: true, text: 'onetwo', old: true });
  expect(result.without).toEqual({ same: false, shown: true, text: 'two', old: false });
});

test('the cleanup runs before the icon is drawn again, and when its row goes away', async ({ menu }) => {
  const steps = await menu.page.evaluate(async () => {
    let calls: string[] = [];
    const steps: Record<string, string[]> = {};
    const step = (name: string) => {
      steps[name] = calls;
      calls = [];
    };
    const menu = new window.ContextMenu({
      search: true,
      items: [
        { id: 'a', label: 'Apple', icon: 'a' },
        { id: 'b', label: 'Banana', icon: 'b', items: [{ label: 'Inside', icon: 'c' }] },
      ],
      renderIcon: (_element, icon) => {
        calls.push(`draw ${icon}`);
        return () => void calls.push(`clean ${icon}`);
      },
    });
    menu.open({ pageX: 50, pageY: 50 });
    step('open');
    menu.update('a', { icon: 'A' });
    step('other icon');
    menu.update('a', { icon: undefined });
    step('no icon');
    menu.update('a', { icon: 'a' });
    step('icon again');
    const key = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    for (const name of ['ArrowDown', 'ArrowDown', 'ArrowRight']) key(name);
    step('submenu opens');
    key('ArrowLeft');
    step('submenu closes');
    const input = document.querySelector('input')!;
    for (const text of ['app', '']) {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      step(`search for "${text}"`);
    }
    menu.remove('a');
    step('remove');
    menu.close();
    step('close');
    return steps;
  });
  expect(steps).toEqual({
    open: ['draw a', 'draw b'],
    'other icon': ['clean a', 'draw A'],
    'no icon': ['clean A'],
    'icon again': ['draw a'],
    'submenu opens': ['draw c'],
    'submenu closes': ['clean c'],
    'search for "app"': ['clean b'],
    'search for ""': ['draw b'],
    remove: ['clean a'],
    close: ['clean b'],
  });
});

test('only a function counts as a cleanup', async ({ menu }) => {
  const text = await menu.page.evaluate(() => {
    const menu = new window.ContextMenu({
      items: [{ id: 'a', label: 'A', icon: 'one' }],
      // The types reject this, but in JavaScript it is easily written.
      renderIcon: ((element: HTMLElement, icon: string) => (element.textContent = icon)) as any,
    });
    menu.open({ pageX: 50, pageY: 50 });
    menu.update('a', { icon: 'two' });
    const text = document.querySelector('.scm-icon')!.textContent;
    menu.close();
    return text;
  });
  expect(text).toBe('two');
  expect(menu.errors).toBe(0);
});

test('mouse events on an icon come from its row', async ({ menu }) => {
  await menu.page.evaluate(() => {
    const seen: string[] = ((window as any).seen = []);
    const menu = new window.ContextMenu({
      autoClose: false,
      items: [{ label: 'A', icon: 1, action: () => void seen.push('action') }],
      renderIcon: (element) => {
        element.innerHTML = '<svg width="20" height="20"><rect width="20" height="20"/></svg>';
        // Code that draws for others often listens on the element it got.
        for (const type of ['contextmenu', 'click']) element.addEventListener(type, () => seen.push(type));
      },
    });
    menu.open({ pageX: 50, pageY: 50 });
  });
  const box = (await menu.page.locator('.scm-icon svg').boundingBox())!;
  await menu.page.mouse.click(box.x + 10, box.y + 10, { button: 'right' });
  await menu.page.mouse.click(box.x + 10, box.y + 10);
  expect(await menu.page.evaluate(() => (window as any).seen)).toEqual(['action']);
});
