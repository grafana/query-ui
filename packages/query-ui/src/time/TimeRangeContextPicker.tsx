import { TimeRangePicker } from '@grafana/ui';

import { useTimeRange } from '../hooks/useTimeRange';

export function TimeRangeContextPicker() {
  const ctx = useTimeRange();

  return (
    <TimeRangePicker
      value={ctx.value}
      timeZone={ctx.timeZone}
      isOnCanvas
      onChange={ctx.onChangeTimeRange}
      onChangeTimeZone={ctx.onChangeTimeZone}
      onMoveBackward={() => {}}
      onMoveForward={() => {}}
      onZoom={() => {}}
    />
  );
}
