import { css } from '@emotion/css';
import { useSearchParams } from 'react-router-dom';
import type { GrafanaTheme2 } from '@grafana/data';
import { GridPanelLayout, GridPanelLayoutItem } from '@grafana/query-ui';
import { Field, RadioButtonGroup, Stack, useStyles2 } from '@grafana/ui';

import { DemoPanel } from '../components/DemoPanel';
import { ScenarioPage } from '../components/ScenarioPage';

type ContainerMode = 'screen' | 'box' | 'auto';

const containerOptions: Array<{ label: string; value: ContainerMode }> = [
  { label: 'Fill the screen', value: 'screen' },
  { label: '480px box', value: 'box' },
  { label: 'No height', value: 'auto' },
];

const panelCountOptions = [
  { label: '6 panels', value: 6 },
  { label: '12 panels', value: 12 },
];

const MIN_ROW_HEIGHT = 150;

/**
 * A `fillHeight` grid in three kinds of parent, picked with the `container`
 * search param: the space left on screen, a fixed 480px box, and a parent
 * with no definite height. The first panel spans two columns and the second
 * spans two rows. Each mounted panel carries a `fill-panel-N` test id, and
 * `grid-container` wraps the grid, so e2e tests can measure the layout.
 */
export function FillHeightGridDemoPage() {
  const styles = useStyles2(getStyles);
  const [searchParams, setSearchParams] = useSearchParams();
  const container = parseContainer(searchParams.get('container'));
  const panelCount = searchParams.get('panels') === '12' ? 12 : 6;

  const setParam = (key: string, value: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set(key, value);
      return next;
    });
  };

  return (
    <ScenarioPage
      title="Fill-height grid demo"
      description={`Rows share the parent's height and never shrink below ${MIN_ROW_HEIGHT}px. When they don't fit, the grid scrolls.`}
      fillViewport={container === 'screen'}
    >
      <Stack direction="row" gap={2} wrap="wrap">
        <Field label="Parent" noMargin>
          <RadioButtonGroup
            options={containerOptions}
            value={container}
            onChange={(value) => setParam('container', value)}
          />
        </Field>
        <Field label="Panels" noMargin>
          <RadioButtonGroup
            options={panelCountOptions}
            value={panelCount}
            onChange={(value) => setParam('panels', String(value))}
          />
        </Field>
      </Stack>
      <div data-testid="grid-container" className={styles[container]}>
        <GridPanelLayout
          fillHeight
          columns={3}
          rowHeight={MIN_ROW_HEIGHT}
          isLazy
        >
          {Array.from({ length: panelCount }, (_, index) => {
            const panel = <TestPanel key={index} index={index} />;
            if (index === 0) {
              return (
                <GridPanelLayoutItem key={index} colSpan={2}>
                  {panel}
                </GridPanelLayoutItem>
              );
            }
            if (index === 1) {
              return (
                <GridPanelLayoutItem key={index} rowSpan={2}>
                  {panel}
                </GridPanelLayoutItem>
              );
            }
            return panel;
          })}
        </GridPanelLayout>
      </div>
    </ScenarioPage>
  );
}

function TestPanel({ index }: { index: number }) {
  return (
    <div data-testid={`fill-panel-${index}`} style={{ height: '100%' }}>
      <DemoPanel title={`Panel ${index}`} />
    </div>
  );
}

function parseContainer(value: string | null): ContainerMode {
  return value === 'box' || value === 'auto' ? value : 'screen';
}

const getStyles = (theme: GrafanaTheme2) => ({
  // A flex item in the viewport-high content area, so its height is the
  // space left below the controls.
  screen: css({
    flex: 1,
    minHeight: 0,
  }),
  box: css({
    height: 480,
    marginTop: theme.spacing(2),
  }),
  auto: css({
    marginTop: theme.spacing(2),
  }),
});
