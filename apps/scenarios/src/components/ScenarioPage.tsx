import { TimeRangeContextPicker, TimeRangeRefresh } from '@grafana/query-ui';

import { PluginPage, type PluginPageProps } from './PluginPage';

interface ScenarioPageProps extends Pick<
  PluginPageProps,
  'title' | 'description' | 'children' | 'fillViewport'
> {
  showTimeControls?: boolean;
}

export function ScenarioPage({
  title,
  description,
  children,
  showTimeControls = true,
  fillViewport,
}: ScenarioPageProps) {
  return (
    <PluginPage
      title={title}
      description={description}
      fillViewport={fillViewport}
      breadcrumbs={[{ text: 'Scenarios', url: '/' }, { text: title }]}
      actions={
        showTimeControls ? (
          <>
            <TimeRangeContextPicker />
            <TimeRangeRefresh />
          </>
        ) : undefined
      }
    >
      {children}
    </PluginPage>
  );
}
