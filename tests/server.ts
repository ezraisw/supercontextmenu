import { createServer } from 'vite';

/**
 * Starts the server for the test pages before all tests, and stops it afterwards.
 *
 * Playwright's `webServer` setting isn't used, because it first connects to the port to see whether a server is
 * already there. In WSL with mirrored networking, connecting to an unused port gets no answer and hangs.
 */
export default async function startServer() {
  // Without `watch: null`, saving a file during a test run would reload all pages and close their menus. It only works
  // without vite.config.ts, which has other settings for watching.
  const server = await createServer({ configFile: false, server: { port: 4179, watch: null } });
  await server.listen();
  // playwright.config.ts reads this in the worker processes, which start later.
  process.env.TEST_URL = server.resolvedUrls!.local[0];
  return () => server.close();
}
