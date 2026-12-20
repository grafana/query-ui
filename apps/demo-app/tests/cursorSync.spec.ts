import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const DEMO_PATH = '/cursor-sync-demo';

function panel(page: Page, title: string) {
  return page.getByRole('region', { name: title });
}

/**
 * Horizontal position of the panel's vertical crosshair line. A hidden
 * crosshair is at 0 before the first hover and parked at -10 after it.
 */
function crosshairX(page: Page, title: string) {
  return panel(page, title)
    .locator('.u-cursor-x')
    .evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41);
}

async function expectCrosshairShown(page: Page, titles: string[]) {
  for (const title of titles) {
    await expect
      .poll(() => crosshairX(page, title), { message: `${title} should show a crosshair` })
      .toBeGreaterThan(0);
  }
}

async function expectCrosshairHidden(page: Page, titles: string[]) {
  for (const title of titles) {
    await expect
      .poll(() => crosshairX(page, title), { message: `${title} should not show a crosshair` })
      .toBeLessThanOrEqual(0);
  }
}

/**
 * Hovers the panel's plot and waits for its own crosshair, so the checks on
 * other panels run after the hover has landed.
 */
async function hoverPlot(page: Page, title: string) {
  const plot = panel(page, title).locator('.u-over');
  await expect(plot).toBeVisible();
  // Scroll first: uPlot reads the plot's position on mouse moves, and a move
  // that also scrolls the page can land on the position before the scroll.
  await plot.scrollIntoViewIfNeeded();
  const box = await plot.boundingBox();
  if (!box) {
    throw new Error(`${title} has no plot area`);
  }
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2, { steps: 5 });
  await expectCrosshairShown(page, [title]);
}

test.describe('Cursor sync demo', () => {
  test.beforeEach(async ({ gotoPage, page }) => {
    await gotoPage(DEMO_PATH);
    // Wait until every panel has drawn its plot
    await expect(page.locator('.u-over')).toHaveCount(8);
  });

  test('shares the cursor between panels below one provider', async ({ page }) => {
    await hoverPlot(page, 'Requests');

    await expectCrosshairShown(page, ['Errors', 'Latency']);
    await expectCrosshairHidden(page, ['CPU (scope: cpu)', 'Memory (scope: memory)', 'Unsynced']);
  });

  test('shares the cursor between providers that name the same scope', async ({ page }) => {
    await hoverPlot(page, 'CPU (scope: cpu)');

    await expectCrosshairShown(page, ['Load (scope: cpu)']);
    await expectCrosshairHidden(page, ['Memory (scope: memory)', 'Swap (scope: memory)', 'Requests', 'Unsynced']);
  });

  test('never shares the cursor of a panel outside any provider', async ({ page }) => {
    await hoverPlot(page, 'Unsynced');

    await expectCrosshairHidden(page, ['Requests', 'CPU (scope: cpu)', 'Memory (scope: memory)']);
  });

  test('stops sharing the cursor when sync is turned off', async ({ page }) => {
    await page.getByRole('radio', { name: 'Off' }).check({ force: true });
    await hoverPlot(page, 'Requests');

    await expectCrosshairHidden(page, ['Errors', 'Latency']);
  });
});
