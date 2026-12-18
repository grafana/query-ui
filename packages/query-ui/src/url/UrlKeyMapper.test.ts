import { beforeEach, describe, expect, it } from 'vitest';

import { UrlKeyManager } from './UrlKeyMapper';

describe('UrlKeyManager', () => {
  let registry: UrlKeyManager;

  beforeEach(() => {
    registry = new UrlKeyManager();
  });

  describe('claim', () => {
    it('gives the first owner the keys it asks for', () => {
      expect(registry.claim('a', ['from', 'to'])).toEqual({
        from: 'from',
        to: 'to',
      });
    });

    it('numbers the keys of every owner after the first', () => {
      registry.claim('a', ['from', 'to']);

      expect(registry.claim('b', ['from', 'to'])).toEqual({
        from: 'from2',
        to: 'to2',
      });
      expect(registry.claim('c', ['from', 'to'])).toEqual({
        from: 'from3',
        to: 'to3',
      });
    });

    it('only numbers the keys that are taken', () => {
      registry.claim('a', ['from']);

      expect(registry.claim('b', ['from', 'to'])).toEqual({
        from: 'from2',
        to: 'to',
      });
    });

    it('returns the same keys when the same owner claims again', () => {
      const first = registry.claim('a', ['from', 'to']);

      expect(registry.claim('a', ['from', 'to'])).toBe(first);
      expect(registry.claim('b', ['from'])).toEqual({ from: 'from2' });
    });

    it('hands a released key to the next owner', () => {
      registry.claim('a', ['from']);
      registry.claim('b', ['from']);
      registry.commit('b');
      registry.release('a');

      expect(registry.claim('c', ['from'])).toEqual({ from: 'from' });
      expect(registry.claim('d', ['from'])).toEqual({ from: 'from3' });
    });

    it('should move an uncommitted owner onto a key the old owner released', () => {
      registry.claim('old', ['refresh']);
      registry.commit('old');
      registry.claim('new', ['refresh']);
      registry.release('old');

      expect(registry.commit('new')).toEqual({ refresh: 'refresh' });
      expect(registry.claim('next', ['refresh'])).toEqual({
        refresh: 'refresh2',
      });
    });

    it('should leave a committed owner on its numbered key', () => {
      registry.claim('outer', ['from']);
      registry.commit('outer');
      registry.claim('inner', ['from']);
      registry.commit('inner');
      registry.release('outer');

      expect(registry.claim('inner', ['from'])).toEqual({ from: 'from2' });
    });

    it('should move a replaced nested pair onto the keys the old pair held', () => {
      for (const owner of ['oldOuter', 'oldInner']) {
        registry.claim(owner, ['from']);
        registry.commit(owner);
      }

      registry.claim('newOuter', ['from']);
      registry.claim('newInner', ['from']);
      // Released inner first, so the handover has to cascade.
      registry.release('oldInner');
      registry.release('oldOuter');

      expect(registry.commit('newOuter')).toEqual({ from: 'from' });
      expect(registry.commit('newInner')).toEqual({ from: 'from2' });
    });

    it('gives an owner the keys it held before back', () => {
      const outer = registry.claim('outer', ['from', 'to']);
      const inner = registry.claim('inner', ['from', 'to']);

      registry.release('outer');
      registry.release('inner');

      // Claimed back in the opposite order, the way effects run child before
      // parent: both owners still end up on the keys they started with.
      expect(registry.claim('inner', ['from', 'to'], inner)).toBe(inner);
      expect(registry.claim('outer', ['from', 'to'], outer)).toBe(outer);
    });

    it('allocates a fresh key when the one held before is taken', () => {
      const previous = registry.claim('a', ['from']);

      registry.release('a');
      registry.claim('b', ['from']);

      expect(registry.claim('a', ['from'], previous)).toEqual({
        from: 'from2',
      });
    });

    it('allocates fresh keys when the key set has changed', () => {
      const previous = registry.claim('a', ['from']);

      registry.release('a');

      expect(registry.claim('a', ['from', 'to'], previous)).toEqual({
        from: 'from',
        to: 'to',
      });
    });

    it('ignores a release for an owner that holds nothing', () => {
      registry.release('nobody');

      expect(registry.claim('a', ['from'])).toEqual({ from: 'from' });
    });
  });

  describe('with a namespace', () => {
    it('should prefix keys with the namespace', () => {
      expect(
        new UrlKeyManager({ namespace: 'gmd' }).claim('a', ['metric']),
      ).toEqual({
        metric: 'gmd-metric',
      });
    });

    it('should not prefix excluded keys', () => {
      expect(
        new UrlKeyManager({ namespace: 'gmd' }).claim('a', [
          'from',
          'to',
          'timezone',
        ]),
      ).toEqual({ from: 'from', to: 'to', timezone: 'timezone' });
    });

    it('should prefix every key that excludeFromNamespace leaves out', () => {
      const manager = new UrlKeyManager({
        namespace: 'gmd',
        excludeFromNamespace: ['metric'],
      });

      expect(manager.claim('a', ['metric', 'from'])).toEqual({
        metric: 'metric',
        from: 'gmd-from',
      });
    });

    it('should number a second claim after the prefix', () => {
      const manager = new UrlKeyManager({ namespace: 'gmd' });

      manager.claim('a', ['metric']);

      expect(manager.claim('b', ['metric'])).toEqual({ metric: 'gmd-metric2' });
    });
  });
});
