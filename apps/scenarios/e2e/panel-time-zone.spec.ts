import { expect, test } from '@playwright/test';

test.use({ timezoneId: 'America/New_York' });

test('should update the time axis and sample time when the provider changes zone', async ({
  page,
}) => {
  const ticks = page.getByRole('group', { name: 'Time axis' }).locator('span');
  const firstSample = page.getByText(/^First sample:/);
  const tokyoLabel = page.getByText('Show Tokyo time', { exact: true });

  await page.goto('/panel-time-zone');

  await expect(ticks).toHaveText(['00:00', '03:00', '06:00']);
  await expect(firstSample).toHaveText('First sample: 2025-01-15 00:00:00');

  await tokyoLabel.click();

  await expect(ticks).toHaveText(['09:00', '12:00', '15:00']);
  await expect(firstSample).toHaveText('First sample: 2025-01-15 09:00:00');

  await tokyoLabel.click();

  await expect(ticks).toHaveText(['00:00', '03:00', '06:00']);
  await expect(firstSample).toHaveText('First sample: 2025-01-15 00:00:00');
});
