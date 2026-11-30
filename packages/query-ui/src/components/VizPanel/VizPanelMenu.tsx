import { type ReactElement } from 'react';
import type { PanelMenuItem } from '@grafana/data';
import { Menu, type MenuItemProps } from '@grafana/ui';

export interface VizPanelMenuProps {
  items: PanelMenuItem[];
}

/** Renders panel menu items as a `Menu`. `VizPanel` uses it for its `menu` prop. */
export function VizPanelMenu({ items }: VizPanelMenuProps) {
  return <Menu>{renderItems(items)}</Menu>;
}

function renderItems(
  items: PanelMenuItem[],
): Array<ReactElement<MenuItemProps>> {
  return items.map((item, index) => {
    if (item.type === 'divider') {
      // Dividers usually have no text, so key them by position
      return <Menu.Divider key={`divider-${index}`} />;
    }

    if (item.type === 'group') {
      return (
        <Menu.Group key={item.text} label={item.text}>
          {item.subMenu && renderItems(item.subMenu)}
        </Menu.Group>
      );
    }

    return (
      <Menu.Item
        key={item.text}
        role="menuitem"
        label={item.text}
        icon={item.iconClassName}
        childItems={item.subMenu && renderItems(item.subMenu)}
        url={item.href}
        onClick={item.onClick}
        shortcut={item.shortcut}
        target={item.target || undefined}
      />
    );
  });
}
