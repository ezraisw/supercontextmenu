import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, untilDrawn } from '../menu-page';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string) => readFileSync(root + path, 'utf8');

test('the modules load on a server, where there is no window', () => {
  // The package refers to itself by name here, so this also checks its exports.
  const code = `
    import { ContextMenu } from 'supercontextmenu';
    import { createSuperCm } from 'supercontextmenu/compat';
    const menu = new ContextMenu({ items: [{ id: 'a', label: 'A', icon: 1 }], renderIcon() {}, onClose() {} });
    menu.update('a', { label: 'B' });
    menu.setOptions({ search: true });
    menu.destroy();
    console.log([typeof window, menu.isOpen, menu.items[0].label, createSuperCm().isOpen()].join(' '));
  `;
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' });
  expect(output.trim()).toBe('undefined false B false');
});

test('every export is a file', () => {
  const files = Object.values(JSON.parse(read('package.json')).exports as Record<string, string | Record<string, string>>).flatMap(
    (target) => (typeof target === 'string' ? [target] : Object.values(target)),
  );
  expect(files.filter((file) => !existsSync(root + file))).toEqual([]);
  expect(files).toHaveLength(5);
});

test('only one menu is open across both modules', async ({ page }) => {
  await page.goto('/tests/pages/dist.html');
  await untilDrawn(page);
  const open = await page.evaluate(() => {
    const menu = new window.ContextMenu({ items: [{ label: 'New' }] });
    const at = { pageX: 50, pageY: 50 };
    window.superCm.createMenu([{ label: 'Old' }], at);
    menu.open(at);
    const first = [window.superCm.isOpen(), menu.isOpen];
    window.superCm.createMenu([{ label: 'Old' }], at);
    return [first, [window.superCm.isOpen(), menu.isOpen]];
  });
  expect(open).toEqual([[false, true], [true, false]]);
  await expect(page.locator('.scm-menu')).toHaveCount(1);
});

test('the files for a script tag work on a page without UTF-8', () => {
  for (const name of ['context-menu.min.js', 'context-menu.min.css']) {
    expect(read(`dist/${name}`)).toMatch(/^[\x00-\x7F]+$/);
  }
});

test('the script names its version, author and license', () => {
  const { version } = JSON.parse(read('package.json'));
  const comment = `/*! Super Context Menu ${version}, created by EZ17-1, pwnedgod @ github, MIT license */`;
  expect(read('dist/context-menu.min.js').startsWith(comment)).toBe(true);
});

test('the types stand alone', () => {
  for (const name of ['supercontextmenu.d.ts', 'compat.d.ts']) expect(read(`dist/${name}`)).not.toMatch(/\bimport\b/);
});

test('the package contains only what users need', () => {
  const output = execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  // Depending on its version, npm writes a list with one package or an object with one entry.
  const [{ files }] = Object.values(JSON.parse(output)) as [{ files: { path: string }[] }];
  const names = files.map(({ path }) => path.replace(/^dist\/.*/, 'dist'));
  expect([...new Set(names)].sort()).toEqual(['LICENSE', 'README.md', 'dist', 'package.json']);
});

test('the package needs no other package', () => {
  expect(JSON.parse(read('package.json')).dependencies).toBeUndefined();
});
