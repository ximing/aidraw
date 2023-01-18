import { describe, it, expect } from 'vitest';
import { resizeGroup, mapBBox } from './resize';
import type { BBox } from './bbox';

const orig: BBox = { x: 100, y: 100, width: 200, height: 100 };

describe('resizeGroup', () => {
  it('e 手柄：右侧边随 dx 伸缩', () => {
    expect(resizeGroup(orig, 'e', 50, 0)).toEqual({ x: 100, y: 100, width: 250, height: 100 });
    expect(resizeGroup(orig, 'e', -50, 0)).toEqual({ x: 100, y: 100, width: 150, height: 100 });
  });

  it('w 手柄：左侧边随 dx 伸缩（x 与 width 联动）', () => {
    expect(resizeGroup(orig, 'w', -50, 0)).toEqual({ x: 50, y: 100, width: 250, height: 100 });
    expect(resizeGroup(orig, 'w', 50, 0)).toEqual({ x: 150, y: 100, width: 150, height: 100 });
  });

  it('s 手柄：底边随 dy 伸缩', () => {
    expect(resizeGroup(orig, 's', 0, 30)).toEqual({ x: 100, y: 100, width: 200, height: 130 });
  });

  it('n 手柄：顶边随 dy 伸缩（y 与 height 联动）', () => {
    expect(resizeGroup(orig, 'n', 0, -30)).toEqual({ x: 100, y: 70, width: 200, height: 130 });
    expect(resizeGroup(orig, 'n', 0, 30)).toEqual({ x: 100, y: 130, width: 200, height: 70 });
  });

  it('角手柄 se 同时调整宽和高', () => {
    expect(resizeGroup(orig, 'se', 50, 30)).toEqual({ x: 100, y: 100, width: 250, height: 130 });
  });

  it('角手柄 nw 同时调整 x/y/width/height', () => {
    expect(resizeGroup(orig, 'nw', -50, -30)).toEqual({ x: 50, y: 70, width: 250, height: 130 });
  });

  it('拖到对侧时夹住最小尺寸（默认 min=10）', () => {
    // e 向左拖过左边缘：width 夹到 10
    expect(resizeGroup(orig, 'e', -500, 0)).toEqual({ x: 100, y: 100, width: 10, height: 100 });
    // w 向右拖过右边缘：width 夹到 10，x 停在 orig.x + orig.width - min
    expect(resizeGroup(orig, 'w', 500, 0)).toEqual({ x: 290, y: 100, width: 10, height: 100 });
    // n 向下拖过底边
    expect(resizeGroup(orig, 'n', 0, 500)).toEqual({ x: 100, y: 190, width: 200, height: 10 });
  });

  it('支持自定义 min', () => {
    expect(resizeGroup(orig, 'e', -500, 0, 50)).toEqual({ x: 100, y: 100, width: 50, height: 100 });
  });
});

describe('mapBBox', () => {
  const from: BBox = { x: 0, y: 0, width: 200, height: 100 };

  it('组框等比放大 1.5 倍时子框按比例映射', () => {
    const to: BBox = { x: 0, y: 0, width: 300, height: 150 };
    expect(mapBBox({ x: 100, y: 0, width: 100, height: 100 }, from, to))
      .toEqual({ x: 150, y: 0, width: 150, height: 150 });
  });

  it('组框平移时子框跟随平移（比例 1）', () => {
    const to: BBox = { x: 50, y: 20, width: 200, height: 100 };
    expect(mapBBox({ x: 10, y: 10, width: 40, height: 40 }, from, to))
      .toEqual({ x: 60, y: 30, width: 40, height: 40 });
  });

  it('from 与 to 相同则恒等', () => {
    const child: BBox = { x: 10, y: 10, width: 40, height: 40 };
    expect(mapBBox(child, from, from)).toEqual(child);
  });

  it('fromGroup 宽度为 0 时不产生 NaN', () => {
    const to: BBox = { x: 0, y: 0, width: 100, height: 100 };
    const r = mapBBox({ x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 0, width: 0, height: 0 }, to);
    expect(Number.isFinite(r.x)).toBe(true);
    expect(Number.isFinite(r.width)).toBe(true);
  });
});
