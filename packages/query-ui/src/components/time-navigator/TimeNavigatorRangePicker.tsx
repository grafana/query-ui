import { css } from '@emotion/css';
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import { useState } from 'react';
import {
  dateMath,
  type GrafanaTheme2,
  rangeUtil,
  type TimeRange,
} from '@grafana/data';
import type { TimeZone } from '@grafana/schema';
import {
  getPortalContainer,
  IconButton,
  TimePickerTooltip,
  Tooltip,
  useStyles2,
} from '@grafana/ui';
import { TimeRangeSelector } from '@grafana/ui/unstable';

// Grafana shares TimeRangeSelector with plugins from version 13.4. In older
// versions the import is undefined, so the navigator shows no calendar button.
const isTimeRangeSelectorAvailable =
  typeof (TimeRangeSelector as unknown) === 'function';

interface TimeNavigatorRangePickerProps {
  value: TimeRange;
  timeZone: TimeZone;
  onChange: (range: TimeRange) => void;
}

/**
 * A calendar button that opens Grafana's time range selector in a popover.
 * Its tooltip shows the time range.
 */
export function TimeNavigatorRangePicker(props: TimeNavigatorRangePickerProps) {
  if (!isTimeRangeSelectorAvailable) {
    return null;
  }

  return <RangePickerButton {...props} />;
}

function RangePickerButton({
  value,
  timeZone,
  onChange,
}: TimeNavigatorRangePickerProps) {
  const styles = useStyles2(getStyles);
  const [open, setOpen] = useState(false);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-end',
    strategy: 'fixed',
    // The selector's calendar opens beside it with fixed positioning, which a
    // transform on the popover would turn relative to the popover
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip({ padding: 8 }), shift({ padding: 8 })],
  });
  const { setReference, setFloating } = refs;

  const dismiss = useDismiss(context, {
    // Tooltips and menus inside the selector render in Grafana's portal
    // container, outside the popover
    outsidePress: (event) =>
      !(
        event.target instanceof Node &&
        getPortalContainer().contains(event.target)
      ),
  });
  const role = useRole(context, { role: 'dialog' });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    dismiss,
    role,
  ]);

  const label = `Navigator time range: ${describeRange(value, timeZone)}`;

  return (
    // Tooltip takes over the button's ref, so the popover anchors to this span
    <span ref={setReference} className={styles.trigger}>
      <Tooltip
        content={<TimePickerTooltip timeRange={value} timeZone={timeZone} />}
        placement="bottom"
        show={open ? false : undefined}
      >
        <IconButton
          name="calendar-alt"
          aria-label={label}
          {...getReferenceProps({ onClick: () => setOpen(!open) })}
        />
      </Tooltip>
      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context}>
            <div
              ref={setFloating}
              style={floatingStyles}
              className={styles.popover}
              aria-label="Navigator time range"
              {...getFloatingProps()}
            >
              <TimeRangeSelector
                value={value}
                timeZone={timeZone}
                hideTimeZone
                onChangeTimeZone={noop}
                onChange={(range) => {
                  setOpen(false);
                  onChange(range);
                }}
              />
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </span>
  );
}

/** Describes the range like the time picker does, such as "Last 2 days". */
function describeRange(value: TimeRange, timeZone: TimeZone) {
  return rangeUtil.describeTimeRange(
    {
      from: dateMath.isMathString(value.raw.from) ? value.raw.from : value.from,
      to: dateMath.isMathString(value.raw.to) ? value.raw.to : value.to,
    },
    timeZone,
  );
}

function noop() {}

const getStyles = (theme: GrafanaTheme2) => ({
  trigger: css({
    display: 'inline-flex',
  }),
  popover: css({
    zIndex: theme.zIndex.dropdown,
  }),
});
