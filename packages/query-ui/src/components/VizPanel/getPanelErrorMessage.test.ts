import { getPanelErrorMessage } from './getPanelErrorMessage';

describe('getPanelErrorMessage', () => {
  it('should join messages in order', () => {
    const errors = [{ message: 'bad query' }, { message: 'timeout' }];

    expect(getPanelErrorMessage({ errors })).toBe('bad query, timeout');
  });

  it('should prefer the error list over the legacy error', () => {
    const errors = [{ message: 'timeout' }];
    const error = { message: 'legacy' };

    expect(getPanelErrorMessage({ errors, error })).toBe('timeout');
  });

  it('should use the legacy error when the list is empty', () => {
    const error = { message: 'too many series' };

    expect(getPanelErrorMessage({ errors: [], error })).toBe('too many series');
  });

  it('should use the legacy error when the list is absent', () => {
    const error = { message: 'too many series' };

    expect(getPanelErrorMessage({ error })).toBe('too many series');
  });

  it('should skip missing messages without extra separators', () => {
    const errors = [{ refId: 'A' }, { message: 'timeout' }];

    expect(getPanelErrorMessage({ errors })).toBe('timeout');
  });

  it('should return undefined when no error has a message', () => {
    expect(getPanelErrorMessage({ errors: [{ refId: 'A' }] })).toBeUndefined();
  });

  it('should return undefined without errors', () => {
    expect(getPanelErrorMessage({})).toBeUndefined();
  });
});
