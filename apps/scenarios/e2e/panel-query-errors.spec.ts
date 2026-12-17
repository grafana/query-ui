import { expect, test } from '@playwright/test';

test('should show query errors in the header without hiding the series', async ({
  page,
}) => {
  await page.goto('/many-series-demo');

  const series = page.getByTestId('fake-series A-series-1');
  const simulateError = page.getByText('Simulate query error', { exact: true });
  const status = page.getByRole('button', { name: 'Panel status' });

  await expect(series).toBeVisible();
  await expect(status).toHaveCount(0);

  await simulateError.click();
  await status.hover();
  await expect(page.getByRole('tooltip')).toHaveText(
    'Too many series, Query timed out',
  );
  await expect(series).toBeVisible();

  await simulateError.click();
  await expect(status).toHaveCount(0);
});
