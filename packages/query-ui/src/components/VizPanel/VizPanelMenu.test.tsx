import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { VizPanelMenu } from './VizPanelMenu';

describe('VizPanelMenu', () => {
  it('should render each item as a menu item', () => {
    render(<VizPanelMenu items={[{ text: 'Explore' }]} />);

    expect(
      screen.getByRole('menuitem', { name: 'Explore' }),
    ).toBeInTheDocument();
  });

  it('should render a group label', () => {
    render(
      <VizPanelMenu
        items={[
          { text: 'Navigation', type: 'group', subMenu: [{ text: 'Explore' }] },
        ]}
      />,
    );

    expect(
      screen.getByRole('group', { name: 'Navigation' }),
    ).toBeInTheDocument();
  });

  it('should call onClick when an item is clicked', async () => {
    const onClick = vi.fn();
    render(<VizPanelMenu items={[{ text: 'Explore', onClick }]} />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Explore' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('should focus the first item when it opens', () => {
    render(<VizPanelMenu items={[{ text: 'Explore' }]} />);

    expect(screen.getByRole('menuitem', { name: 'Explore' })).toHaveFocus();
  });
});
