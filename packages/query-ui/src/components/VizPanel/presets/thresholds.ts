import { type ThresholdsConfig, ThresholdsMode } from '@grafana/data';

/**
 * Percentage-based green, yellow, red thresholds. Grafana stores the base step
 * as `null`; `-Infinity` is the same base step without a type cast.
 */
export function trafficLightThresholds(
  warning: number,
  critical: number,
  warningColor = '#EAB839',
): ThresholdsConfig {
  return {
    mode: ThresholdsMode.Percentage,
    steps: [
      { value: -Infinity, color: 'green' },
      { value: warning, color: warningColor },
      { value: critical, color: 'red' },
    ],
  };
}
