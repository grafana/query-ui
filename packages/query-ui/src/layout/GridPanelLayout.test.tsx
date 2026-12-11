import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GridPanelLayout,
  GridPanelLayoutItem,
  type GridPanelLayoutProps,
} from './GridPanelLayout';

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

interface FakeObserver {
  callback: ObserverCallback;
  options?: IntersectionObserverInit;
  target?: Element;
  disconnected: boolean;
}

let observers: FakeObserver[] = [];

const MD_MEDIA = '(max-width:768.95px)';

function renderGrid(props: Omit<GridPanelLayoutProps, 'children'> = {}) {
  const { container } = render(
    <GridPanelLayout {...props}>
      <div>A</div>
    </GridPanelLayout>,
  );
  return container.firstElementChild!;
}

/**
 * The declarations the grid gets below the `md` breakpoint. jsdom's
 * getComputedStyle ignores media queries, so this reads the stylesheet.
 * `selectorSuffix` picks a nested rule, for example `>*` for the grid items.
 */
function getMdStyle(grid: Element, selectorSuffix = '') {
  const selector = `.${grid.classList[0]}${selectorSuffix}`;
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
      if (
        !(rule instanceof CSSMediaRule) ||
        !rule.conditionText.includes(MD_MEDIA)
      ) {
        continue;
      }
      for (const inner of Array.from(rule.cssRules)) {
        if (inner instanceof CSSStyleRule && inner.selectorText === selector) {
          return inner.style;
        }
      }
    }
  }
  return undefined;
}

function setInView(target: Element, isIntersecting: boolean) {
  act(() => {
    for (const observer of observers) {
      if (observer.target === target && !observer.disconnected) {
        observer.callback([{ isIntersecting }]);
      }
    }
  });
}

beforeEach(() => {
  observers = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private record: FakeObserver;
      constructor(
        callback: ObserverCallback,
        options?: IntersectionObserverInit,
      ) {
        this.record = { callback, options, disconnected: false };
        observers.push(this.record);
      }
      observe(target: Element) {
        this.record.target = target;
      }
      disconnect() {
        this.record.disconnected = true;
      }
      unobserve() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('GridPanelLayout', () => {
  it('renders all children without observers when not lazy', () => {
    render(
      <GridPanelLayout>
        <div>A</div>
        <div>B</div>
      </GridPanelLayout>,
    );

    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
    expect(observers).toHaveLength(0);
  });

  describe('sizing', () => {
    it('fits 400px columns and 320px rows by default', () => {
      const style = getComputedStyle(renderGrid());

      expect(style.display).toBe('grid');
      expect(style.gridTemplateColumns).toBe(
        'repeat(auto-fit, minmax(min(400px, 100%), 1fr))',
      );
      expect(style.gridAutoRows).toBe('320px');
      expect(style.rowGap).toBe('8px');
      expect(style.columnGap).toBe('8px');
      expect(style.overflow).not.toBe('auto');
    });

    it('sets a fixed number of equal columns with columns', () => {
      const style = getComputedStyle(renderGrid({ columns: 3 }));
      expect(style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
    });

    it('fits as many columns as the width allows with minColumnWidth', () => {
      const style = getComputedStyle(renderGrid({ minColumnWidth: 250 }));
      expect(style.gridTemplateColumns).toBe(
        'repeat(auto-fit, minmax(min(250px, 100%), 1fr))',
      );
    });

    it('prefers columns over minColumnWidth', () => {
      const style = getComputedStyle(
        renderGrid({ columns: 2, minColumnWidth: 250 }),
      );
      expect(style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    });

    it('sets the row height with rowHeight', () => {
      const style = getComputedStyle(renderGrid({ rowHeight: 180 }));
      expect(style.gridAutoRows).toBe('180px');
    });

    it('sets the row and column gap with gap', () => {
      const style = getComputedStyle(renderGrid({ gap: 2 }));
      expect(style.rowGap).toBe('16px');
      expect(style.columnGap).toBe('16px');
    });

    it('lets rowGap and columnGap override gap', () => {
      const style = getComputedStyle(
        renderGrid({ gap: 2, rowGap: 0, columnGap: 3 }),
      );
      expect(style.rowGap).toBe('0px');
      expect(style.columnGap).toBe('24px');
    });

    it('lets the raw CSS props override the sizing props', () => {
      const style = getComputedStyle(
        renderGrid({
          columns: 4,
          templateColumns: '1fr 2fr',
          rowHeight: 180,
          autoRows: '100px',
        }),
      );
      expect(style.gridTemplateColumns).toBe('1fr 2fr');
      expect(style.gridAutoRows).toBe('100px');
    });

    it('applies the raw CSS props on their own', () => {
      const style = getComputedStyle(
        renderGrid({
          templateColumns: '1fr 1fr',
          autoRows: '100px',
          rowGap: 2,
          columnGap: 3,
        }),
      );
      expect(style.gridTemplateColumns).toBe('1fr 1fr');
      expect(style.gridAutoRows).toBe('100px');
      expect(style.rowGap).toBe('16px');
      expect(style.columnGap).toBe('24px');
    });
  });

  describe('with fillHeight', () => {
    it('takes the parent height and scrolls when the rows do not fit', () => {
      const style = getComputedStyle(renderGrid({ fillHeight: true }));
      expect(style.height).toBe('100%');
      expect(style.overflow).toBe('auto');
    });

    it('shares the height between rows of at least rowHeight', () => {
      expect(
        getComputedStyle(renderGrid({ fillHeight: true })).gridAutoRows,
      ).toBe('minmax(320px, 1fr)');
      cleanup();
      expect(
        getComputedStyle(renderGrid({ fillHeight: true, rowHeight: 150 }))
          .gridAutoRows,
      ).toBe('minmax(150px, 1fr)');
    });

    it('lets autoRows override the row sizing but still fills the parent', () => {
      const style = getComputedStyle(
        renderGrid({ fillHeight: true, autoRows: '200px' }),
      );
      expect(style.gridAutoRows).toBe('200px');
      expect(style.height).toBe('100%');
    });
  });

  describe('below the md breakpoint', () => {
    it('collapses a grid sized by the sizing props to one column', () => {
      for (const props of [{}, { columns: 3 }, { minColumnWidth: 250 }]) {
        const grid = renderGrid(props);
        expect(getMdStyle(grid)?.gridTemplateColumns).toBe(
          'repeat(1, minmax(0, 1fr))',
        );
        cleanup();
      }
    });

    it('drops item spans in a single column', () => {
      const grid = renderGrid({ columns: 3 });
      const items = getMdStyle(grid, '>*');
      expect(items?.gridColumn).toBe('auto');
      expect(items?.getPropertyPriority('grid-column')).toBe('important');
    });

    it('keeps raw templateColumns', () => {
      const grid = renderGrid({ templateColumns: '1fr 1fr' });
      expect(getMdStyle(grid)?.gridTemplateColumns ?? '').toBe('');
      expect(getMdStyle(grid, '>*')).toBeUndefined();
    });

    it('uses the md column options instead of a single column', () => {
      let grid = renderGrid({ columns: 4, md: { columns: 2 } });
      expect(getMdStyle(grid)?.gridTemplateColumns).toBe(
        'repeat(2, minmax(0, 1fr))',
      );
      expect(getMdStyle(grid, '>*')).toBeUndefined();
      cleanup();

      grid = renderGrid({ md: { minColumnWidth: 200 } });
      expect(getMdStyle(grid)?.gridTemplateColumns).toBe(
        'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
      );
      cleanup();

      grid = renderGrid({ md: { templateColumns: '1fr 1fr' } });
      expect(getMdStyle(grid)?.gridTemplateColumns).toBe('1fr 1fr');
      expect(getMdStyle(grid, '>*')).toBeUndefined();
    });

    it('drops item spans with md columns set to 1', () => {
      const grid = renderGrid({
        templateColumns: '1fr 1fr',
        md: { columns: 1 },
      });
      expect(getMdStyle(grid)?.gridTemplateColumns).toBe(
        'repeat(1, minmax(0, 1fr))',
      );
      expect(getMdStyle(grid, '>*')?.gridColumn).toBe('auto');
    });

    it('keeps the row sizing unless md changes it', () => {
      const grid = renderGrid({ rowHeight: 200, fillHeight: true });
      const style = getMdStyle(grid);
      expect(style?.gridAutoRows ?? '').toBe('');
      expect(style?.height ?? '').toBe('');
    });

    it('keeps fillHeight when md only changes the row height', () => {
      const grid = renderGrid({ fillHeight: true, md: { rowHeight: 160 } });
      expect(getMdStyle(grid)?.gridAutoRows).toBe('minmax(160px, 1fr)');
    });

    it('turns fillHeight off with md.fillHeight false', () => {
      const grid = renderGrid({
        fillHeight: true,
        rowHeight: 200,
        md: { fillHeight: false },
      });
      const style = getMdStyle(grid);
      expect(style?.gridAutoRows).toBe('200px');
      expect(style?.height).toBe('auto');
      expect(style?.overflow).toBe('visible');
    });

    it('turns fillHeight on with md.fillHeight true', () => {
      const grid = renderGrid({ md: { fillHeight: true } });
      const style = getMdStyle(grid);
      expect(style?.gridAutoRows).toBe('minmax(320px, 1fr)');
      expect(style?.height).toBe('100%');
      expect(style?.overflow).toBe('auto');
    });

    it('applies md gaps and raw md options', () => {
      const grid = renderGrid({
        md: { gap: 2, columnGap: 0, autoRows: '120px', rowHeight: 300 },
      });
      const style = getMdStyle(grid);
      expect(style?.rowGap).toBe('16px');
      expect(style?.columnGap).toBe('0px');
      expect(style?.gridAutoRows).toBe('120px');
    });
  });

  describe('when lazy', () => {
    it('does not mount children until they come into view', () => {
      render(
        <GridPanelLayout isLazy>
          <div>A</div>
          <div>B</div>
        </GridPanelLayout>,
      );

      expect(screen.queryByText('A')).not.toBeInTheDocument();
      expect(screen.queryByText('B')).not.toBeInTheDocument();
      expect(observers).toHaveLength(2);
    });

    it('mounts only the child that comes into view', () => {
      const { container } = render(
        <GridPanelLayout isLazy>
          <div>A</div>
          <div>B</div>
        </GridPanelLayout>,
      );

      const cells = container.firstElementChild!.children;
      setInView(cells[1], true);

      expect(screen.queryByText('A')).not.toBeInTheDocument();
      expect(screen.getByText('B')).toBeInTheDocument();
    });

    it('keeps a child mounted after it leaves the view', () => {
      const { container } = render(
        <GridPanelLayout isLazy>
          <div>A</div>
        </GridPanelLayout>,
      );

      const cell = container.firstElementChild!.children[0];
      setInView(cell, true);
      setInView(cell, false);

      expect(screen.getByText('A')).toBeInTheDocument();
    });

    it('passes lazyRootMargin to the observer', () => {
      render(
        <GridPanelLayout isLazy lazyRootMargin="300px">
          <div>A</div>
        </GridPanelLayout>,
      );

      expect(observers[0].options?.rootMargin).toBe('300px');
    });

    // A fillHeight grid scrolls itself, and rootMargin alone only applies
    // to the viewport.
    it('applies lazyRootMargin inside scrolling ancestors too', () => {
      render(
        <GridPanelLayout isLazy fillHeight lazyRootMargin="300px">
          <div>A</div>
        </GridPanelLayout>,
      );

      expect(observers[0].options?.scrollMargin).toBe('300px');
    });

    it('places the lazy wrapper using the GridPanelLayoutItem placement', () => {
      const { container } = render(
        <GridPanelLayout isLazy>
          <GridPanelLayoutItem gridColumn="1 / span 2">
            <div>A</div>
          </GridPanelLayoutItem>
        </GridPanelLayout>,
      );

      const cell = container.firstElementChild!.children[0] as HTMLElement;
      expect(cell.style.gridColumn).toBe('1 / span 2');
    });

    it('places the lazy wrapper using colSpan and rowSpan', () => {
      const { container } = render(
        <GridPanelLayout isLazy columns={3}>
          <GridPanelLayoutItem colSpan={2} rowSpan={2}>
            <div>A</div>
          </GridPanelLayoutItem>
        </GridPanelLayout>,
      );

      const cell = container.firstElementChild!.children[0] as HTMLElement;
      expect(cell.style.gridColumn).toBe('span 2');
      expect(cell.style.gridRow).toBe('span 2');
    });

    it('disconnects observers on unmount', () => {
      const { unmount } = render(
        <GridPanelLayout isLazy>
          <div>A</div>
        </GridPanelLayout>,
      );

      unmount();
      expect(observers.every((o) => o.disconnected)).toBe(true);
    });

    it('mounts children immediately without IntersectionObserver', () => {
      vi.stubGlobal('IntersectionObserver', undefined);

      render(
        <GridPanelLayout isLazy>
          <div>A</div>
        </GridPanelLayout>,
      );

      expect(screen.getByText('A')).toBeInTheDocument();
    });
  });
});

describe('GridPanelLayoutItem', () => {
  it('sets grid placement', () => {
    render(
      <GridPanelLayoutItem gridColumn="span 2" gridRow="1 / 3">
        <div>A</div>
      </GridPanelLayoutItem>,
    );

    const item = screen.getByText('A').parentElement!;
    expect(item.style.gridColumn).toBe('span 2');
    expect(item.style.gridRow).toBe('1 / 3');
  });

  it('spans columns and rows with colSpan and rowSpan', () => {
    render(
      <GridPanelLayoutItem colSpan={2} rowSpan={3}>
        <div>A</div>
      </GridPanelLayoutItem>,
    );

    const item = screen.getByText('A').parentElement!;
    expect(item.style.gridColumn).toBe('span 2');
    expect(item.style.gridRow).toBe('span 3');
  });

  it('lets gridColumn and gridRow override the spans', () => {
    render(
      <GridPanelLayoutItem
        colSpan={2}
        rowSpan={3}
        gridColumn="1 / -1"
        gridRow="2"
      >
        <div>A</div>
      </GridPanelLayoutItem>,
    );

    const item = screen.getByText('A').parentElement!;
    expect(item.style.gridColumn).toBe('1 / -1');
    expect(item.style.gridRow).toBe('2');
  });
});
