import { defineConfig } from '@playwright/test';
import type { Target } from './tests/menu-page';

// BROWSERS=chromium runs a single browser for a quick check.
const browsers = (process.env.BROWSERS ?? 'chromium,firefox,webkit').split(',');

export default defineConfig<{ target: Target }>({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { viewport: { width: 900, height: 600 } },
  projects: browsers.flatMap((name) => {
    const browserName = name as 'chromium' | 'firefox' | 'webkit';
    return [
      { name: `old-${name}`, testMatch: /tests\/(shared|compat)\/.*\.spec\.ts/, use: { browserName, target: 'old' as const } },
      { name: `core-${name}`, testMatch: /tests\/(shared|core)\/.*\.spec\.ts/, use: { browserName, target: 'ContextMenu' as const } },
    ];
  }),
});
