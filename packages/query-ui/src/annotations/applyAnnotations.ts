import { type DataFrame, DataTopic, type PanelData } from '@grafana/data';

/**
 * Adds the annotations from annotation query results to panel data, after the
 * annotations the data has already. Results that are missing, for example from
 * a disabled or still loading query, are skipped.
 *
 * Returns `data` itself when there is nothing to add, and a new object
 * otherwise. Wrap the call in `useMemo` so the panel gets the same object until
 * the inputs change:
 *
 * ```tsx
 * const data = useDataQuery({ queries });
 * const annotations = useAnnotationQuery({ query });
 * const panelData = useMemo(
 *   () => applyAnnotations(data.data, annotations.data),
 *   [data.data, annotations.data],
 * );
 * ```
 *
 * Apply annotations after `useDataTransformer`, not before: the transformer
 * runs again whenever the annotations of its input change.
 */
export function applyAnnotations(
  data: PanelData | undefined,
  ...annotations: Array<PanelData | undefined>
): PanelData | undefined {
  if (!data) {
    return data;
  }

  const frames = annotations.flatMap(getAnnotationFrames);

  if (frames.length === 0) {
    return data;
  }

  return {
    ...data,
    annotations: [...(data.annotations ?? []), ...frames],
  };
}

/**
 * The annotation frames of an annotation query result. Series frames count when
 * their meta says they are annotations, the way scenes data layers return them.
 */
function getAnnotationFrames(result: PanelData | undefined): DataFrame[] {
  if (!result) {
    return [];
  }

  const fromSeries = result.series.filter(
    (frame) => frame.meta?.dataTopic === DataTopic.Annotations,
  );

  return [...(result.annotations ?? []), ...fromSeries];
}
