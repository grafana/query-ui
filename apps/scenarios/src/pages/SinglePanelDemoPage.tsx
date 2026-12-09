import { Menu } from '@grafana/ui';

import { DemoPanel } from '../components/DemoPanel';
import { ScenarioPage } from '../components/ScenarioPage';

const panelMenu = (
  <Menu>
    <Menu.Group label="Navigation">
      <Menu.Item
        role="menuitem"
        label="Explore"
        icon="compass"
        shortcut="p x"
      />
      <Menu.Item
        role="menuitem"
        label="Grafana docs"
        icon="external-link-alt"
        url="https://grafana.com/docs/"
        target="_blank"
      />
    </Menu.Group>
    <Menu.Divider />
    <Menu.Item
      role="menuitem"
      label="More"
      icon="apps"
      childItems={[
        <Menu.Item
          key="copy-url"
          role="menuitem"
          label="Copy URL"
          icon="copy"
          onClick={() =>
            void navigator.clipboard.writeText(window.location.href)
          }
        />,
      ]}
    />
  </Menu>
);

export function SinglePanelDemoPage() {
  return (
    <ScenarioPage
      title="Single panel demo"
      description="Renders a single panel backed by a fake random-walk data source, with a panel menu."
    >
      {/* VizPanel fills its parent, and PluginPage gives it no height */}
      <div style={{ height: 300 }}>
        <DemoPanel title="Panel A" menu={panelMenu} />
      </div>
    </ScenarioPage>
  );
}
