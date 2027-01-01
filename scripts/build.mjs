// Writes everything in dist. Run it with `npm run build`.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'lightningcss';
import { build } from 'vite';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const comment = `/*! Super Context Menu ${version}, created by EZ17-1, pwnedgod @ github, MIT license */`;

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
const shared = { configFile: false, publicDir: false, logLevel: 'warn' };
const output = { outDir: 'dist', emptyOutDir: false, target: 'es2022' };

// The modules. Both load the engine from a file of its own, so that only one menu is open at a time.
await build({
  ...shared,
  build: {
    ...output,
    minify: false,
    lib: { entry: { supercontextmenu: 'src/supercontextmenu.ts', compat: 'src/compat.ts' }, formats: ['es'] },
    rolldownOptions: { output: { entryFileNames: '[name].js', chunkFileNames: 'engine.js' } },
  },
});

// The version for a script tag. The minifier would remove a normal banner.
await build({
  ...shared,
  build: {
    ...output,
    minify: true,
    lib: { entry: 'src/script.ts', formats: ['iife'], name: 'unused', fileName: () => 'context-menu.min.js' },
    rolldownOptions: { output: { postBanner: comment } },
  },
});

copyFileSync('src/style.css', 'dist/style.css');
const css = transform({ filename: 'style.css', code: readFileSync('src/style.css'), minify: true }).code.toString();
// The minifier writes the arrow as a character, which a page without UTF-8 would show wrong.
writeFileSync('dist/context-menu.min.css', css.replaceAll('\u25B6', '\\25B6'));

const types = mkdtempSync(join(tmpdir(), 'supercontextmenu-'));
execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json', '--outDir', types], { stdio: 'inherit' });
for (const name of ['supercontextmenu.d.ts', 'compat.d.ts']) copyFileSync(join(types, name), join('dist', name));
rmSync(types, { recursive: true });
