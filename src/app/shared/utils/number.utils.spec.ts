import { clampNonNegative } from './number.utils';

describe('clampNonNegative', () => {
  it('keeps an empty value so the field can be cleared', () => {
    expect(clampNonNegative('')).toBe('');
  });

  it('keeps non-negative integers and decimals as typed', () => {
    expect(clampNonNegative('0')).toBe('0');
    expect(clampNonNegative('5')).toBe('5');
    expect(clampNonNegative('12.75')).toBe('12.75');
    expect(clampNonNegative('0.5')).toBe('0.5');
  });

  it('keeps a decimal that is still being typed', () => {
    expect(clampNonNegative('1.')).toBe('1.');
    expect(clampNonNegative('.5')).toBe('.5');
    expect(clampNonNegative('1.50')).toBe('1.50');
  });

  it('replaces a negative number with 0', () => {
    expect(clampNonNegative('-1')).toBe('0');
    expect(clampNonNegative('-0.01')).toBe('0');
  });

  it('replaces text that is not a number with 0', () => {
    expect(clampNonNegative('abc')).toBe('0');
    expect(clampNonNegative('-')).toBe('0');
    expect(clampNonNegative('.')).toBe('0');
    expect(clampNonNegative(' ')).toBe('0');
  });
});
