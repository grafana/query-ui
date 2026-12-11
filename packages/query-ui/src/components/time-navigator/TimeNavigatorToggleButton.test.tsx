import { fireEvent, render, screen } from '@testing-library/react';

import { TimeNavigatorToggleButton } from './TimeNavigatorToggleButton';

describe('TimeNavigatorToggleButton', () => {
  it('offers to hide the navigator while it shows', () => {
    const onToggle = vi.fn();
    render(<TimeNavigatorToggleButton isOpen onToggle={onToggle} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Hide time navigator' }),
    );

    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it('offers to show the navigator while it is hidden', () => {
    const onToggle = vi.fn();
    render(<TimeNavigatorToggleButton isOpen={false} onToggle={onToggle} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Show time navigator' }),
    );

    expect(onToggle).toHaveBeenCalledWith(true);
  });
});
