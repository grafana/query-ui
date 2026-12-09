import { renderHook } from '@testing-library/react';
import {
  DataTopic,
  LoadingState,
  type PanelData,
  toDataFrame,
} from '@grafana/data';

import { useApplyAnnotations } from './useApplyAnnotations';

const timeRange = {} as PanelData['timeRange'];

function panelData(extra: Partial<PanelData> = {}): PanelData {
  return { state: LoadingState.Done, series: [], timeRange, ...extra };
}

const frame = toDataFrame({
  fields: [{ name: 'time', values: [1] }],
  meta: { dataTopic: DataTopic.Annotations },
});

describe('useApplyAnnotations', () => {
  it('adds the annotations to the data', () => {
    const data = panelData();
    const annotations = panelData({ annotations: [frame] });

    const { result } = renderHook(() => useApplyAnnotations(data, annotations));

    expect(result.current?.annotations).toEqual([frame]);
  });

  it('returns the same object while the inputs are the same', () => {
    const data = panelData();
    const annotations = panelData({ annotations: [frame] });

    const { result, rerender } = renderHook(() =>
      useApplyAnnotations(data, annotations),
    );
    const first = result.current;
    rerender();

    expect(result.current).toBe(first);
  });

  it('returns a new object when an annotation result changes', () => {
    const data = panelData();
    const { result, rerender } = renderHook(
      ({ annotations }) => useApplyAnnotations(data, annotations),
      { initialProps: { annotations: panelData({ annotations: [frame] }) } },
    );
    const first = result.current;

    rerender({ annotations: panelData({ annotations: [frame, frame] }) });

    expect(result.current).not.toBe(first);
    expect(result.current?.annotations).toHaveLength(2);
  });

  it('returns the data itself when there is nothing to add', () => {
    const data = panelData();

    const { result } = renderHook(() => useApplyAnnotations(data, undefined));

    expect(result.current).toBe(data);
  });
});
