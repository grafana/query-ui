import { PageLayoutType } from '@grafana/data';
import { PluginPage } from '@grafana/runtime';
import { TimeRangeContextPicker, TimeRangeRefresh } from '@grafana/query-ui';
import { PLUGIN_BASE_URL } from 'constants';
import React from 'react';

interface PageWrapperProps {
  title: string;
  /**
   * The page layout. `PageLayoutType.Canvas` drops the page header, with its title
   * and time controls, so the page has to render its own time controls.
   */
  layout?: PageLayoutType;
  children: React.ReactNode;
}

export function PageWrapper({ title, layout, children }: PageWrapperProps) {
  const actions = (
    <>
      <TimeRangeContextPicker />
      <TimeRangeRefresh />
    </>
  );

  const pageNav = { text: title, parentItem: { text: 'Scenes2 demos', url: PLUGIN_BASE_URL } };

  return (
    <PluginPage pageNav={pageNav} layout={layout} actions={actions}>
      {children}
    </PluginPage>
  );
}
