import type { PanelData } from '@grafana/data';

/** Joins query errors for display, falling back to the legacy single error. */
export function getPanelErrorMessage({
  errors,
  error,
}: Pick<PanelData, 'errors' | 'error'>): string | undefined {
  if (!errors?.length) {
    return error?.message;
  }

  const messages = errors.map(({ message }) => message).filter(Boolean);
  return messages.join(', ') || undefined;
}
