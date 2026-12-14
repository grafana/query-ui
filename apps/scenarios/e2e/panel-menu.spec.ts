import { expect, test } from '@playwright/test';

test.describe('panel menu', () => {
  test('should open the menu with its items', async ({ page }) => {
    await page.goto('/single-panel-demo');

    await page.getByRole('button', { name: 'Menu for panel Panel A' }).click();

    await expect(page.getByRole('group', { name: 'Navigation' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Explore' })).toBeFocused();
  });
});
