import { useCallback } from 'react';
import type { TimeRange } from '@grafana/data';
import { t } from '@grafana/i18n';
import { TimeRangePicker } from '@grafana/ui';

import { useTimeRange } from '../hooks/useTimeRange';
import {
  getMoveDurations,
  getShiftedTimeRange,
  getZoomedTimeRange,
  isValidTimeRange,
  type TimeRangeDirection,
} from './utils';

export function TimeRangeContextPicker() {
  const { value, timeZone, onChangeTimeRange, onChangeTimeZone } =
    useTimeRange();

  const changeIfValid = useCallback(
    (timeRange: TimeRange) => {
      if (isValidTimeRange(timeRange)) {
        onChangeTimeRange(timeRange);
      }
    },
    [onChangeTimeRange],
  );

  const onZoom = useCallback(
    () => changeIfValid(getZoomedTimeRange(value, 2)),
    [value, changeIfValid],
  );

  const onMove = useCallback(
    (direction: TimeRangeDirection) =>
      changeIfValid(getShiftedTimeRange({ direction, timeRange: value })),
    [value, changeIfValid],
  );

  const { moveBackwardDuration, moveForwardDuration } = getMoveDurations(value);

  return (
    <TimeRangePicker
      value={value}
      timeZone={timeZone}
      isOnCanvas
      onChange={onChangeTimeRange}
      onChangeTimeZone={onChangeTimeZone}
      onMoveBackward={() => onMove('backward')}
      onMoveForward={() => onMove('forward')}
      onZoom={onZoom}
      moveBackwardTooltip={t(
        'grafana-scenes.components.time-picker.move-backward-tooltip',
        'Move {{moveBackwardDuration}} backward',
        { moveBackwardDuration },
      )}
      moveForwardTooltip={
        moveForwardDuration
          ? t(
              'grafana-scenes.components.time-picker.move-forward-tooltip',
              'Move {{moveForwardDuration}} forward',
              { moveForwardDuration },
            )
          : undefined
      }
    />
  );
}
