import { expect, test } from '@playwright/test';

test('should show the returned series count beside the panel title', async ({
  page,
}) => {
  await page.goto('/many-series-demo');
  await expect(page.getByTestId('title-items-container')).toContainText(
    '3 series returned',
  );
});
