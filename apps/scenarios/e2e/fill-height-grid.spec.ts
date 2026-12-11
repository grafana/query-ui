import { expect, type Page, test } from '@playwright/test';

// Kept in step with FillHeightGridDemoPage.
const MIN_ROW_HEIGHT = 150;
const GAP = 8;

test.use({ viewport: { width: 1280, height: 800 } });

interface Box {
  bottom: number;
  height: number;
  width: number;
}

/** Measures the grid and its cells. Lazy cells keep their size before they mount. */
async function measureGrid(page: Page) {
  await expect(page.getByTestId('fill-panel-0')).toBeVisible();

  return page.getByTestId('grid-container').evaluate((container) => {
    const grid = container.firstElementChild!;
    const box = (element: Element): Box => {
      const { bottom, height, width } = element.getBoundingClientRect();
      return { bottom, height, width };
    };

    return {
      grid: box(grid),
      cells: Array.from(grid.children, box),
      gridScrolls: grid.scrollHeight > grid.clientHeight,
      documentScrolls:
        document.documentElement.scrollHeight > window.innerHeight,
    };
  });
}

test.describe('fill-height grid layout', () => {
  test('shares the height left on screen between the rows', async ({
    page,
  }) => {
    const rowHeights: number[] = [];
    const gridHeights: number[] = [];

    for (const height of [800, 1100]) {
      await page.setViewportSize({ width: 1280, height });
      await page.goto('/fill-height-grid-demo?container=screen');
      const { grid, cells, gridScrolls, documentScrolls } =
        await measureGrid(page);

      // Six panels in three columns make three rows.
      const rowHeight = (grid.height - 2 * GAP) / 3;
      expect(rowHeight).toBeGreaterThan(MIN_ROW_HEIGHT);
      expect(cells[2].height).toBeCloseTo(rowHeight, 0);
      // The second panel spans two rows, the first spans two columns.
      expect(cells[1].height).toBeCloseTo(2 * rowHeight + GAP, 0);
      expect(cells[0].width).toBeCloseTo(2 * cells[2].width + GAP, 0);
      expect(gridScrolls).toBe(false);
      expect(documentScrolls).toBe(false);

      rowHeights.push(rowHeight);
      gridHeights.push(grid.height);
    }

    // The extra 300px of window go to the grid, split over three rows.
    expect(gridHeights[1] - gridHeights[0]).toBeCloseTo(300, 0);
    expect(rowHeights[1] - rowHeights[0]).toBeCloseTo(100, 0);
  });

  test('keeps rows at the minimum height and scrolls the grid when they do not fit', async ({
    page,
  }) => {
    await page.goto('/fill-height-grid-demo?container=box&panels=12');
    const { grid, cells, gridScrolls } = await measureGrid(page);

    expect(grid.height).toBe(480);
    expect(cells[2].height).toBeCloseTo(MIN_ROW_HEIGHT, 0);
    expect(gridScrolls).toBe(true);
  });

  test('keeps rows at the minimum height when the parent has no definite height', async ({
    page,
  }) => {
    await page.goto('/fill-height-grid-demo?container=auto&panels=12');
    const { grid, cells, gridScrolls, documentScrolls } =
      await measureGrid(page);

    // Twelve panels make five rows.
    expect(grid.height).toBeCloseTo(5 * MIN_ROW_HEIGHT + 4 * GAP, 0);
    expect(cells[2].height).toBeCloseTo(MIN_ROW_HEIGHT, 0);
    expect(gridScrolls).toBe(false);
    expect(documentScrolls).toBe(true);
  });

  test('mounts lazy panels as the grid scrolls them into view', async ({
    page,
  }) => {
    await page.goto('/fill-height-grid-demo?container=box&panels=12');
    await expect(page.getByTestId('fill-panel-0')).toBeVisible();

    // The last row is inside the viewport's lazy margin, but the grid clips it.
    const lastPanel = page.getByTestId('fill-panel-11');
    await expect(lastPanel).toHaveCount(0);

    await page.getByTestId('grid-container').evaluate((container) => {
      const grid = container.firstElementChild!;
      grid.scrollTop = grid.scrollHeight;
    });

    await expect(lastPanel).toBeVisible();
    await expect(lastPanel).toContainText('Panel 11');
  });

  test('stacks the panels in one scrolling column below the md breakpoint', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await page.goto('/fill-height-grid-demo?container=screen');
    const { grid, cells, gridScrolls, documentScrolls } =
      await measureGrid(page);

    expect(cells).toHaveLength(6);
    for (const cell of cells) {
      expect(cell.width).toBeCloseTo(grid.width, 0);
    }
    // Seven rows don't fit, so they stay at the minimum and the grid scrolls.
    expect(cells[0].height).toBeCloseTo(MIN_ROW_HEIGHT, 0);
    expect(cells[1].height).toBeCloseTo(2 * MIN_ROW_HEIGHT + GAP, 0);
    expect(gridScrolls).toBe(true);
    expect(documentScrolls).toBe(false);
  });
});
