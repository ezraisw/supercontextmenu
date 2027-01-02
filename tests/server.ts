import { createServer } from 'vite';

/**
 * Starts the server for the test pages before all tests, and stops it afterwards.
 *
 * Playwright's `webServer` setting isn't used, because it first connects to the port to see whether a server is
 * already there. In WSL with mirrored networking, connecting to an unused port gets no answer and hangs.
 */
export default async function startServer() {
  // Without `hmr: false`, saving a file during a test run would reload all pages and close their menus.
  // The tests check errors of the pages themselves, and some cause them on purpose, so Vite doesn't have to print them.
  const server = await createServer({ server: { port: 4179, hmr: false, forwardConsole: false } });
  await server.listen();
  // playwright.config.ts reads this in the worker processes, which start later.
  process.env.TEST_URL = server.resolvedUrls!.local[0];
  return () => server.close();
}
