import { describe, it, expect } from 'vitest';
import { applyTextStyle, segmentText, segmentTextLines, shiftTextStyles, styleOfRange } from './textstyle';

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
describe('segmentTextLines', () => {
  it('按换行拆行,段文本不含换行符,start 偏移正确', () => {
    expect(segmentTextLines('ab\ncd', [])).toEqual([
      [{ text: 'ab', start: 0, style: {} }],
      [{ text: 'cd', start: 3, style: {} }],
    ]);
  });
  it('样式 range 跨行时在行边界断开', () => {
    expect(segmentTextLines('ab\ncd', [{ start: 1, end: 4, bold: true }])).toEqual([
      [
        { text: 'a', start: 0, style: {} },
        { text: 'b', start: 1, style: { bold: true } },
      ],
      [
        { text: 'c', start: 3, style: { bold: true } },
        { text: 'd', start: 4, style: {} },
      ],
    ]);
  });
  it('空行保留为空段数组', () => {
    expect(segmentTextLines('a\n\nb', [])).toEqual([
      [{ text: 'a', start: 0, style: {} }],
      [],
      [{ text: 'b', start: 3, style: {} }],
    ]);
  });
});

describe('styleOfRange', () => {
  it('空 ranges → 无样式（{}）', () => {
    expect(styleOfRange([], 0, 5)).toEqual({});
  });
  it('选区被同一 range 完整覆盖 → 返回该样式', () => {
    expect(styleOfRange([{ start: 0, end: 10, bold: true, fontSize: 20 }], 2, 5)).toEqual({
      bold: true,
      fontSize: 20,
    });
  });
  it('选区内样式不一致 → null', () => {
    expect(styleOfRange([{ start: 0, end: 3, bold: true }], 0, 5)).toBeNull();
  });
  it('选区跨两个不同样式 range → null', () => {
    const r = styleOfRange(
      [
        { start: 0, end: 3, bold: true },
        { start: 3, end: 6, italic: true },
      ],
      0,
      6,
    );
    expect(r).toBeNull();
  });
  it('选区跨两个相同样式 range → 视为统一', () => {
    const r = styleOfRange(
      [
        { start: 0, end: 3, bold: true },
        { start: 3, end: 6, bold: true },
      ],
      0,
      6,
    );
    expect(r).toEqual({ bold: true });
  });
  it('空选区（end<=start）→ null', () => {
    expect(styleOfRange([{ start: 0, end: 3, bold: true }], 2, 2)).toBeNull();
  });
});

describe('shiftTextStyles', () => {
  it('文本不变 → 原数组引用返回', () => {
    const ranges = [{ start: 1, end: 4, bold: true }];
    expect(shiftTextStyles('hello', 'hello', ranges)).toBe(ranges);
  });
  it('range 之前插入 → 整体平移', () => {
    expect(shiftTextStyles('hello', 'Xhello', [{ start: 1, end: 4, bold: true }])).toEqual([
      { start: 2, end: 5, bold: true },
    ]);
  });
  it('range 内部插入 → range 扩展覆盖插入文本', () => {
    expect(shiftTextStyles('hello', 'heXllo', [{ start: 1, end: 4, bold: true }])).toEqual([
      { start: 1, end: 5, bold: true },
    ]);
  });
  it('range 之后插入 → 不变（内容等值时原引用返回）', () => {
    const ranges = [{ start: 0, end: 2, bold: true }];
    expect(shiftTextStyles('hello', 'helloX', ranges)).toBe(ranges);
  });
  it('range 之前删除 → 整体前移', () => {
    expect(shiftTextStyles('hello', 'ello', [{ start: 1, end: 4, bold: true }])).toEqual([
      { start: 0, end: 3, bold: true },
    ]);
  });
  it('删除与 range 头部重叠 → 左端收缩到删除点', () => {
    // "hello" 删 [0,2) → "llo"：[1,4) 收缩为 [0,2)
    expect(shiftTextStyles('hello', 'llo', [{ start: 1, end: 4, bold: true }])).toEqual([
      { start: 0, end: 2, bold: true },
    ]);
  });
  it('删除与 range 尾部重叠 → 右端收缩到删除点', () => {
    // "hello" 删 [3,5) → "hel"：[1,4) 收缩为 [1,3)
    expect(shiftTextStyles('hello', 'hel', [{ start: 1, end: 4, bold: true }])).toEqual([
      { start: 1, end: 3, bold: true },
    ]);
  });
  it('删除完全覆盖 range → 该 range 移除', () => {
    expect(shiftTextStyles('hello', 'ho', [{ start: 1, end: 4, bold: true }])).toEqual([]);
  });
  it('range 内部删除 → range 收缩', () => {
    // "hello" 删位置 2 → "helo"：[1,4) 收缩为 [1,3)
    expect(shiftTextStyles('hello', 'helo', [{ start: 1, end: 4, bold: true }])).toEqual([
      { start: 1, end: 3, bold: true },
    ]);
  });
  it('替换（删短插长）→ 区间按新长度修正', () => {
    // "hello" [1,3) 替换为 "XYZ" → "hXYZlo"：[1,4) 扩展为 [1,5)
    expect(shiftTextStyles('hello', 'hXYZlo', [{ start: 1, end: 4, bold: true }])).toEqual([
      { start: 1, end: 5, bold: true },
    ]);
  });
  it('被删文本分隔的两个同样式 range 变相邻 → 合并', () => {
    // "aXb" 删 X → "ab"：[0,1) 与 [2,3) 合并为 [0,2)
    const r = shiftTextStyles('aXb', 'ab', [
      { start: 0, end: 1, bold: true },
      { start: 2, end: 3, bold: true },
    ]);
    expect(r).toEqual([{ start: 0, end: 2, bold: true }]);
  });
  it('不同样式相邻不合并', () => {
    const r = shiftTextStyles('aXb', 'ab', [
      { start: 0, end: 1, bold: true },
      { start: 2, end: 3, italic: true },
    ]);
    expect(r).toEqual([
      { start: 0, end: 1, bold: true },
      { start: 1, end: 2, italic: true },
    ]);
  });
  it('清空全文 → 所有 range 移除', () => {
    expect(shiftTextStyles('hello', '', [{ start: 1, end: 4, bold: true }])).toEqual([]);
  });
  it('多 range 混合：部分平移、部分移除', () => {
    // "hello world" 删 [0,6) → "world"
    const r = shiftTextStyles('hello world', 'world', [
      { start: 1, end: 3, bold: true },
      { start: 6, end: 8, italic: true },
    ]);
    expect(r).toEqual([{ start: 0, end: 2, italic: true }]);
  });
});
