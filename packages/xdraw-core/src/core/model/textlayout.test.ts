import { describe, it, expect } from 'vitest';
import { lineDy, linePrefix } from './textlayout';

describe('lineDy', () => {
  it('fontSize × lineHeight', () => {
    expect(lineDy({ fontSize: 14, lineHeight: 1.2 })).toBeCloseTo(16.8);
    expect(lineDy({ fontSize: 14, lineHeight: 2 })).toBe(28);
    expect(lineDy({ fontSize: 20, lineHeight: 1 })).toBe(20);
  });
});

describe('linePrefix', () => {
  it('none → 空前缀', () => {
    expect(linePrefix('none', 0)).toBe('');
    expect(linePrefix('none', 5)).toBe('');
  });

  it('bullet → 每行 • ', () => {
    expect(linePrefix('bullet', 0)).toBe('• ');
    expect(linePrefix('bullet', 3)).toBe('• ');
  });

  it('number → 按行号 1. 2. 3.', () => {
    expect(linePrefix('number', 0)).toBe('1. ');
    expect(linePrefix('number', 1)).toBe('2. ');
    expect(linePrefix('number', 9)).toBe('10. ');
  });
});
