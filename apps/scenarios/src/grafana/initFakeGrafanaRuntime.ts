import {
  type DataSourceInstanceSettings,
  standardTransformers,
  standardTransformersRegistry,
} from '@grafana/data';
import {
  setDataSourceSrv,
  setPluginImportUtils,
  setRunRequest,
} from '@grafana/runtime';
import { initializeLoggersRegistry } from '@grafana/runtime/unstable';

import {
  FAKE_LABELED_DATASOURCE_UID,
  FAKE_RANDOM_WALK_DATASOURCE_UID,
  FAKE_TIMESERIES_PANEL_ID,
} from './constants';
import { FakeDataSourceSrv } from './fakeDataSourceSrv';
import { FakeLabeledDataSource } from './FakeLabeledDataSource';
import { FakeRandomWalkDataSource } from './FakeRandomWalkDataSource';
import { runFakeRequest } from './fakeRunRequest';
import { fakeTimeSeriesPanelPlugin } from './FakeTimeSeriesPanel';
import { createFakeDataSourcePluginMeta } from './pluginMeta';

let initialized = false;

/**
 * Fakes the subset of @grafana/runtime service wiring that Grafana's own
 * GrafanaApp.init() performs on boot (public/app/app.ts):
 * initializeLoggersRegistry, setDataSourceSrv, setRunRequest and
 * setPluginImportUtils. Those are what
 * @grafana/query-ui's VizPanel and useDataQuery read through getDataSourceSrv,
 * getRunRequest and getPluginImportUtils, so without them both would throw
 * outside a real Grafana instance. It also registers the transformers
 * useDataTransformer looks up. Call once, before the app renders.
 */
export function initFakeGrafanaRuntime(): void {
  if (initialized) {
    return;
  }

  initialized = true;

  // The runtime's data source lookups log through this registry before they
  // fall back to the DataSourceSrv below, and throw when it isn't set up
  initializeLoggersRegistry();

  const instanceSettings: DataSourceInstanceSettings = {
    uid: FAKE_RANDOM_WALK_DATASOURCE_UID,
    name: 'Fake random walk',
    type: 'fake-random-walk',
    meta: createFakeDataSourcePluginMeta(
      'fake-random-walk',
      'Fake random walk',
    ),
    readOnly: true,
    access: 'direct',
    jsonData: {},
  };

  const labeledInstanceSettings: DataSourceInstanceSettings = {
    uid: FAKE_LABELED_DATASOURCE_UID,
    name: 'Fake labeled',
    type: 'fake-labeled',
    meta: createFakeDataSourcePluginMeta('fake-labeled', 'Fake labeled'),
    readOnly: true,
    access: 'direct',
    jsonData: {},
  };

  setDataSourceSrv(
    new FakeDataSourceSrv([
      {
        instanceSettings,
        dataSource: new FakeRandomWalkDataSource(instanceSettings),
      },
      {
        instanceSettings: labeledInstanceSettings,
        dataSource: new FakeLabeledDataSource(labeledInstanceSettings),
      },
    ]),
  );

  setRunRequest(runFakeRequest);

  // Grafana fills this registry on boot with every transformer and its editor.
  // The scenarios only need the limit transformer, and no editors.
  const { limitTransformer } = standardTransformers;
  standardTransformersRegistry.setInit(() => [
    {
      id: limitTransformer.id,
      name: limitTransformer.name,
      description: limitTransformer.description,
      transformation: () => Promise.resolve(limitTransformer),
      editor: () => null,
      imageDark: '',
      imageLight: '',
    },
  ]);

  const panelPlugins = new Map([
    [FAKE_TIMESERIES_PANEL_ID, fakeTimeSeriesPanelPlugin],
  ]);

  setPluginImportUtils({
    getPanelPluginFromCache: (id) => panelPlugins.get(id),
    importPanelPlugin: async (id) => {
      const plugin = panelPlugins.get(id);

      if (!plugin) {
        throw new Error(`No fake panel plugin registered for id "${id}"`);
      }

      return plugin;
    },
  });
}
