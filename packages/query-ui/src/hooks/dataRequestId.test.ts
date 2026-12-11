import { hashKey } from '@tanstack/react-query';

import { dataRequestId } from './dataRequestId';

describe('dataRequestId', () => {
  it('is 16 hex characters', () => {
    expect(dataRequestId('')).toMatch(/^[0-9a-f]{16}$/);
    expect(dataRequestId('["data",[{"refId":"A"}]]')).toMatch(/^[0-9a-f]{16}$/);
  });

  it('stays 16 characters for a large query', () => {
    const queryHash = hashKey([
      'data',
      [{ refId: 'A', rawFrameContent: 'x'.repeat(100_000) }],
    ]);

    expect(queryHash.length).toBeGreaterThan(100_000);
    expect(dataRequestId(queryHash)).toMatch(/^[0-9a-f]{16}$/);
  });

  it('gives the same id for the same hash', () => {
    const queryHash = hashKey(['data', [{ refId: 'A', expr: 'up' }]]);

    expect(dataRequestId(queryHash)).toBe(dataRequestId(queryHash));
  });

  it('gives different ids for hashes that differ in one character', () => {
    const base = 'x'.repeat(10_000);
    const ids = new Set(
      ['', 'a', 'b', `${base}a`, `${base}b`, `a${base}`, `b${base}`].map(
        dataRequestId,
      ),
    );

    expect(ids.size).toBe(7);
  });

  it('gives no collisions across many similar hashes', () => {
    const ids = new Set<string>();

    for (let i = 0; i < 100_000; i++) {
      ids.add(dataRequestId(hashKey(['data', [{ refId: 'A', expr: i }]])));
    }

    expect(ids.size).toBe(100_000);
  });
});
