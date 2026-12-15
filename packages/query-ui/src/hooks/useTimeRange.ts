import React from 'react';

import {
  ParentTimeRangeContext,
  TimeRangeContext,
  type TimeRangeContextState,
} from '../time/TimeRangeContext';

export function useTimeRange() {
  const ctx = React.useContext(TimeRangeContext);

  if (!ctx) {
    throw new Error('TimeRangeContext not found');
  }

  return ctx;
}

/**
 * The time range of the provider above the closest one, or `undefined` when the
 * closest provider is the top one. Lets a component inside a nested
 * `TimeRangeContextProvider` read and set the range around it, the way
 * `TimeNavigatorPanel` sets the range it selects.
 */
export function useParentTimeRange(): TimeRangeContextState | undefined {
  return React.useContext(ParentTimeRangeContext);
}
