import { describe, expect, it } from 'vitest';

import type { ScriptQuery } from '../sandbox/api';
import {
  bool,
  color,
  cssSize,
  flex,
  flexBasis,
  isFnRef,
  isNodesRef,
  num,
  oneOf,
  pickPrimitives,
  responsive,
  str,
  toDataQuery,
} from './props';

describe('prop readers', () => {
  it('str accepts strings only and truncates them', () => {
    expect(str('abcdef', 3)).toBe('abc');
    expect(str(5)).toBeUndefined();
    expect(str({ toString: () => 'x' })).toBeUndefined();
  });

  it('num clamps finite numbers and rejects everything else', () => {
    expect(num(50, 0, 10)).toBe(10);
    expect(num(-5, 0, 10)).toBe(0);
    expect(num(Number.NaN, 0, 10)).toBeUndefined();
    expect(num(Number.POSITIVE_INFINITY, 0, 10)).toBeUndefined();
    expect(num('5', 0, 10)).toBeUndefined();
  });

  it('bool and oneOf accept only exact values', () => {
    expect(bool(true)).toBe(true);
    expect(bool('true')).toBeUndefined();
    expect(oneOf('row', ['row', 'column'] as const)).toBe('row');
    expect(oneOf('grid', ['row', 'column'] as const)).toBeUndefined();
  });

  it.each(['red', 'dark-green', '#fff', '#12345678'])(
    'color accepts %s',
    (value) => {
      expect(color(value)).toBe(value);
    },
  );

  it.each([
    'red; background: url(https://example.com)',
    'url(x)',
    'rgb(0,0,0)',
    '#12',
    'expression(alert(1))',
  ])('color rejects %s', (value) => {
    expect(color(value)).toBeUndefined();
  });

  it.each([20, '0', '320px', '12.5rem', '50%', '100vh', 'auto', 'fit-content'])(
    'cssSize accepts %s',
    (value) => {
      expect(cssSize(value)).toBe(value);
    },
  );

  it.each([
    'calc(100% - 10px)',
    'url(x)',
    'var(--x)',
    '10px; position: fixed',
    '10px\n',
    '-10px',
    '99999px',
    '10',
    '',
    true,
  ])('cssSize rejects %j', (value) => {
    expect(cssSize(value)).toBeUndefined();
  });

  it('cssSize clamps numbers', () => {
    expect(cssSize(-1)).toBe(0);
    expect(cssSize(1e9)).toBe(1000);
  });

  it.each(['auto', 'initial', '0', '50%', '200px'])(
    'flexBasis accepts %s',
    (value) => {
      expect(flexBasis(value)).toBe(value);
    },
  );

  it.each(['10rem', '200', 'calc(1px)', '1px;', 0])(
    'flexBasis rejects %j',
    (value) => {
      expect(flexBasis(value)).toBeUndefined();
    },
  );

  it.each([1, '1', '1 0', '0 1 auto', '1 1 200px', '0.5 1 50%'])(
    'flex accepts %s',
    (value) => {
      expect(flex(value)).toBe(value);
    },
  );

  it.each(['auto', '1 auto', '1 1 200px 1', '1  1', '1 1 url(x)', '1;', ''])(
    'flex rejects %j',
    (value) => {
      expect(flex(value)).toBeUndefined();
    },
  );

  it('recognizes handler and node references', () => {
    expect(isFnRef({ $fn: '/i0#onClick' })).toBe(true);
    expect(isFnRef({ $fn: 1 })).toBe(false);
    expect(isNodesRef({ $nodes: [] })).toBe(true);
    expect(isNodesRef({ $nodes: 'x' })).toBe(false);
  });

  it('pickPrimitives keeps only allowlisted keys with primitive values', () => {
    const picked = pickPrimitives(
      {
        colorMode: 'background',
        graphMode: { nested: true },
        unknown: 'x',
        textMode: 0,
      },
      ['colorMode', 'graphMode', 'textMode'],
    );

    expect(picked).toEqual({ colorMode: 'background', textMode: 0 });
    expect(pickPrimitives('nope', ['a'])).toEqual({});
  });
});

describe('responsive', () => {
  const read = (v: unknown) => num(v, 0, 10);

  it('reads a plain value', () => {
    expect(responsive(2, read)).toBe(2);
    expect(responsive('2', read)).toBeUndefined();
  });

  it('keeps valid breakpoints and drops the rest', () => {
    expect(responsive({ xs: 1, md: 4, lg: 'x', huge: 3 }, read)).toEqual({
      xs: 1,
      md: 4,
    });
  });

  it('needs a valid xs', () => {
    expect(responsive({ md: 4 }, read)).toBeUndefined();
    expect(responsive({ xs: 'x', md: 4 }, read)).toBeUndefined();
    expect(responsive([1, 2], read)).toBeUndefined();
  });
});

describe('toDataQuery', () => {
  it('sets refId and uses the data source the script named', () => {
    expect(
      toDataQuery(
        { datasource: 'ds-1', refId: 'Z', scenarioId: 'random_walk' },
        'default',
      ),
    ).toEqual({
      refId: 'A',
      datasource: { uid: 'ds-1' },
      scenarioId: 'random_walk',
    });
  });

  it('falls back to the host default data source, then to none', () => {
    expect(toDataQuery({ expr: 'up' }, 'default')?.datasource).toEqual({
      uid: 'default',
    });
    expect(toDataQuery({ expr: 'up' })?.datasource).toBeUndefined();
  });

  it('ignores a data source that is not a UID string', () => {
    // Scripts aren't type-checked, so the host sees whatever shape they send.
    const query = {
      datasource: { uid: 'x', type: 'prometheus' },
    } as unknown as ScriptQuery;
    expect(toDataQuery(query, 'default')?.datasource).toEqual({
      uid: 'default',
    });
  });

  it('rejects missing and oversized queries', () => {
    expect(toDataQuery(undefined)).toBeUndefined();
    expect(toDataQuery({ expr: 'x'.repeat(5000) })).toBeUndefined();
  });
});
