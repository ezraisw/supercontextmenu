import { expect, test, type Page } from '@playwright/test';
import { untilDrawn } from '../menu-page';

// High enough to show the whole demo. Otherwise Playwright scrolls before it clicks, and the event of that closes
// the menu.
test.use({ viewport: { width: 900, height: 1000 } });

async function openDemo(page: Page): Promise<void> {
  await page.goto('/demo/index.html');
  await untilDrawn(page);
}

test('the demo opens both menus without jQuery', async ({ page }) => {
  let errors = 0;
  page.on('pageerror', () => errors++);
  await openDemo(page);
  const menus = page.locator('.scm-menu');

  await page.locator('#new').click({ button: 'right' });
  await expect(menus).toHaveCount(1);
  await expect(page.locator('.scm-search > input')).toBeFocused();
  await page.getByRole('menuitem', { name: 'Share' }).hover();
  await expect(menus).toHaveCount(2);

  await page.keyboard.press('Escape');
  await expect(menus).toHaveCount(0);
  await page.locator('#old').click({ button: 'right' });
  await expect(page.locator('.context-menu')).toHaveCount(1);

  expect(await page.evaluate(() => 'jQuery' in window)).toBe(false);
  expect(errors).toBe(0);
});

test('an item of the demo edits its own menu', async ({ page }) => {
  await openDemo(page);
  for (const [name, next] of [['Add to favorites', 'Remove from favorites'], ['Remove from favorites', 'Add to favorites']]) {
    await page.locator('#new').click({ button: 'right' });
    await page.getByRole('menuitem', { name }).click();
    await expect(page.locator('#log')).toHaveText(name!);
    await page.locator('#new').click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: next })).toBeVisible();
    await page.keyboard.press('Escape');
  }
});
