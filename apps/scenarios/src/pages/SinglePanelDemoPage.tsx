import type { PanelMenuItem } from '@grafana/data';

import { DemoPanel } from '../components/DemoPanel';
import { ScenarioPage } from '../components/ScenarioPage';

const panelMenu: PanelMenuItem[] = [
  {
    text: 'Navigation',
    type: 'group',
    subMenu: [
      { text: 'Explore', iconClassName: 'compass', shortcut: 'p x' },
      {
        text: 'Grafana docs',
        iconClassName: 'external-link-alt',
        href: 'https://grafana.com/docs/',
        target: '_blank',
      },
    ],
  },
  { text: '', type: 'divider' },
  {
    text: 'More',
    iconClassName: 'apps',
    subMenu: [
      {
        text: 'Copy URL',
        iconClassName: 'copy',
        onClick: () => void navigator.clipboard.writeText(window.location.href),
      },
    ],
  },
];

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
