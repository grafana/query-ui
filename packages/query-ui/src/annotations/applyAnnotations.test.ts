import {
  DataTopic,
  FieldType,
  getDefaultTimeRange,
  LoadingState,
  type PanelData,
  toDataFrame,
} from '@grafana/data';

import { applyAnnotations } from './applyAnnotations';

function panelData(partial: Partial<PanelData> = {}): PanelData {
  return {
    state: LoadingState.Done,
    series: [],
    timeRange: getDefaultTimeRange(),
    ...partial,
  };
}

function annotationFrame(name: string) {
  return toDataFrame({
    name,
    fields: [{ name: 'time', type: FieldType.time, values: [1] }],
    meta: { dataTopic: DataTopic.Annotations },
  });
}

describe('applyAnnotations', () => {
  it('returns undefined data as is', () => {
    const annotations = panelData({ annotations: [annotationFrame('a')] });
    expect(applyAnnotations(undefined, annotations)).toBeUndefined();
  });

  it('returns the same data when there are no annotations to add', () => {
    const data = panelData();
    expect(applyAnnotations(data)).toBe(data);
    expect(applyAnnotations(data, undefined, panelData())).toBe(data);
  });

  it('appends the annotations of each result after the existing ones', () => {
    const existing = annotationFrame('existing');
    const data = panelData({ annotations: [existing] });
    const first = annotationFrame('first');
    const second = annotationFrame('second');

    const result = applyAnnotations(
      data,
      panelData({ annotations: [first] }),
      undefined,
      panelData({ annotations: [second] }),
    );

    expect(result?.annotations).toEqual([existing, first, second]);
    expect(result?.series).toBe(data.series);
    expect(data.annotations).toEqual([existing]);
  });

  it('takes annotation frames from series, the way scenes layers return them', () => {
    const fromSeries = annotationFrame('layer');
    const plainSeries = toDataFrame({ name: 'values', fields: [] });

    const result = applyAnnotations(
      panelData(),
      panelData({ series: [plainSeries, fromSeries] }),
    );

    expect(result?.annotations).toEqual([fromSeries]);
  });
});
