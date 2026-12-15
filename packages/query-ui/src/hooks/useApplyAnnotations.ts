import { useRef } from 'react';
import type { PanelData } from '@grafana/data';

import { applyAnnotations } from '../annotations/applyAnnotations';

interface Memo {
  inputs: Array<PanelData | undefined>;
  result: PanelData | undefined;
}

/**
 * `applyAnnotations` memoized on its inputs. Adds the annotations from
 * annotation query results to panel data, and returns the same object until
 * `data` or one of the results changes.
 *
 * ```tsx
 * const { data } = useDataQuery({ queries });
 * const annotations = useAnnotationQuery({ query });
 * const panelData = useApplyAnnotations(data, annotations.data);
 * ```
 *
 * Apply annotations after `useDataTransformer`, not before: the transformer
 * runs again whenever the annotations of its input change.
 */
export function useApplyAnnotations(
  data: PanelData | undefined,
  ...annotations: Array<PanelData | undefined>
): PanelData | undefined {
  /* eslint-disable react-hooks/refs -- useMemo can't take a variable number of dependencies, so the last inputs live in a ref. */
  const memo = useRef<Memo | undefined>(undefined);
  const inputs = [data, ...annotations];

  const last = memo.current;
  if (
    last &&
    last.inputs.length === inputs.length &&
    last.inputs.every((input, i) => input === inputs[i])
  ) {
    return last.result;
  }

  const result = applyAnnotations(data, ...annotations);
  memo.current = { inputs, result };

  return result;
  /* eslint-enable react-hooks/refs */
}
