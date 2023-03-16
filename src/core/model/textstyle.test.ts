import { describe, it, expect } from 'vitest';
import { applyTextStyle, segmentText } from './textstyle';

describe('applyTextStyle', () => {
  it('空 ranges 应用样式', () => {
    expect(applyTextStyle([], 6, 11, { bold: true })).toEqual([{ start: 6, end: 11, bold: true }]);
  });
  it('与现有 range 部分重叠时切分', () => {
    // [6,11) bold;对 [9,14) 加 italic → [6,9)bold [9,11)bold+italic [11,14)italic
    const r = applyTextStyle([{ start: 6, end: 11, bold: true }], 9, 14, { italic: true });
    expect(r).toEqual([
      { start: 6, end: 9, bold: true },
      { start: 9, end: 11, bold: true, italic: true },
      { start: 11, end: 14, italic: true },
    ]);
  });
  it('相同样式相邻 range 合并', () => {
    const r = applyTextStyle([{ start: 0, end: 5, bold: true }], 5, 8, { bold: true });
    expect(r).toEqual([{ start: 0, end: 8, bold: true }]);
  });
});
describe('segmentText', () => {
  it('全文分段,无样式段 style 为空对象', () => {
    const segs = segmentText('Hello World', [{ start: 6, end: 11, bold: true }]);
    expect(segs.map((s) => s.text)).toEqual(['Hello ', 'World']);
    expect(segs[0].style).toEqual({});
    expect(segs[1].style.bold).toBe(true);
  });
  it('空 textStyles → 单段全文', () => {
    expect(segmentText('abc', [])).toEqual([{ text: 'abc', start: 0, style: {} }]);
  });
});
