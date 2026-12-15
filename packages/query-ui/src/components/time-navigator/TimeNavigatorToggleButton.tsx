import { ToolbarButton } from '@grafana/ui';

export interface TimeNavigatorToggleButtonProps {
  /** Whether the time navigator shows. The button looks active while it does. */
  isOpen: boolean;
  /** Called with the new value, the opposite of `isOpen`, on a click. */
  onToggle: (isOpen: boolean) => void;
}

/**
 * A toolbar button that shows or hides a `TimeNavigatorPanel`. The page keeps the
 * state and renders the navigator only while `isOpen` is true. The button
 * matches `TimeRangeContextPicker`, so it fits beside it.
 *
 * ```tsx
 * const [isOpen, setIsOpen] = useState(true);
 *
 * <TimeRangeContextPicker />
 * <TimeNavigatorToggleButton isOpen={isOpen} onToggle={setIsOpen} />
 * {isOpen && (
 *   <TimeRangeContextProvider initFrom="now-7d" cacheKey="requests-navigator">
 *     <RequestsNavigator />
 *   </TimeRangeContextProvider>
 * )}
 * ```
 */
export function TimeNavigatorToggleButton({
  isOpen,
  onToggle,
}: TimeNavigatorToggleButtonProps) {
  return (
    <ToolbarButton
      icon="bars-clock"
      variant={isOpen ? 'active' : 'canvas'}
      tooltip={isOpen ? 'Hide time navigator' : 'Show time navigator'}
      onClick={() => onToggle(!isOpen)}
    />
  );
}
