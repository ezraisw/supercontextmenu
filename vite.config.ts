import { defineConfig } from 'vite';

// Serves the demo and the test pages. scripts/build.mjs has its own settings for building.
export default defineConfig({
  server: { watch: { ignored: ['**/dist/**', '**/test-results/**', '**/playwright-report/**'] } },
});
