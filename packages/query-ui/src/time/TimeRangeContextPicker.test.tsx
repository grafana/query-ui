import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { CacheProvider } from '../caching/CacheContext';
import { MemoryCache } from '../caching/MemoryCache';
import { useTimeRange } from '../hooks/useTimeRange';
import { TimeRangeContextProvider } from './TimeRangeContext';
import { TimeRangeContextPicker } from './TimeRangeContextPicker';

function Probe() {
  const { from, to } = useTimeRange();
  return (
    <>
      <span>{from}</span>
      <span>{to}</span>
    </>
  );
}

describe('TimeRangeContextPicker', () => {
  it('should zoom out when the zoom button is clicked', async () => {
    render(
      <CacheProvider cache={new MemoryCache()}>
        <TimeRangeContextProvider
          initFrom="2024-01-01T12:00:00.000Z"
          initTo="2024-01-01T13:00:00.000Z"
          timeZone="utc"
        >
          <TimeRangeContextPicker />
          <Probe />
        </TimeRangeContextProvider>
      </CacheProvider>,
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Zoom out time range' }),
    );

    expect(screen.getByText('2024-01-01T11:30:00.000Z')).toBeInTheDocument();
    expect(screen.getByText('2024-01-01T13:30:00.000Z')).toBeInTheDocument();
  });
});
