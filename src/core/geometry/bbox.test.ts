import { describe, it, expect } from 'vitest';
import { nodeBBox, unionBBox, bboxIntersects, bboxContains, anchorPoint, type BBox } from './bbox';
import { createNode } from '../model/factories';

describe('nodeBBox', () => {
  it('由节点位置与尺寸生成包围盒', () => {
    const n = createNode('rect', 10, 20, 'n1'); // 默认 120x80
    expect(nodeBBox(n)).toEqual({ x: 10, y: 20, width: 120, height: 80 });
  });
});

describe('unionBBox', () => {
  it('合并多个包围盒为最小外接盒', () => {
    const a: BBox = { x: 0, y: 0, width: 100, height: 100 };
    const b: BBox = { x: 50, y: -20, width: 100, height: 40 };
    expect(unionBBox([a, b])).toEqual({ x: 0, y: -20, width: 150, height: 120 });
  });

  it('单个盒子返回自身', () => {
    const a: BBox = { x: 5, y: 6, width: 7, height: 8 };
    expect(unionBBox([a])).toEqual(a);
  });

  it('空数组返回零盒', () => {
    expect(unionBBox([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});

describe('bboxIntersects', () => {
  const a: BBox = { x: 0, y: 0, width: 100, height: 100 };

  it('相交返回 true', () => {
    expect(bboxIntersects(a, { x: 50, y: 50, width: 100, height: 100 })).toBe(true);
  });

  it('包含关系返回 true', () => {
    expect(bboxIntersects(a, { x: 10, y: 10, width: 10, height: 10 })).toBe(true);
    expect(bboxIntersects({ x: 10, y: 10, width: 10, height: 10 }, a)).toBe(true);
  });

  it('相离返回 false', () => {
    expect(bboxIntersects(a, { x: 200, y: 0, width: 50, height: 50 })).toBe(false);
    expect(bboxIntersects(a, { x: 0, y: 200, width: 50, height: 50 })).toBe(false);
  });

  it('仅边缘相接（零面积重叠）返回 false', () => {
    expect(bboxIntersects(a, { x: 100, y: 0, width: 50, height: 50 })).toBe(false);
  });

  it('零面积框选（点击）不命中', () => {
    expect(bboxIntersects({ x: 50, y: 50, width: 0, height: 0 }, a)).toBe(false);
  });
});

describe('bboxContains', () => {
  const outer: BBox = { x: 0, y: 0, width: 100, height: 100 };

  it('完全包含返回 true', () => {
    expect(bboxContains(outer, { x: 10, y: 10, width: 20, height: 20 })).toBe(true);
  });

  it('相等返回 true', () => {
    expect(bboxContains(outer, outer)).toBe(true);
  });

  it('部分超出返回 false', () => {
    expect(bboxContains(outer, { x: 90, y: 90, width: 20, height: 20 })).toBe(false);
  });

  it('完全在外返回 false', () => {
    expect(bboxContains(outer, { x: 200, y: 200, width: 10, height: 10 })).toBe(false);
  });

  it('点在盒内返回 true（含边界）', () => {
    expect(bboxContains(outer, { x: 50, y: 50 })).toBe(true);
    expect(bboxContains(outer, { x: 0, y: 0 })).toBe(true);
    expect(bboxContains(outer, { x: 100, y: 100 })).toBe(true);
  });

  it('点在盒外返回 false', () => {
    expect(bboxContains(outer, { x: -1, y: 50 })).toBe(false);
    expect(bboxContains(outer, { x: 50, y: 101 })).toBe(false);
  });
});

describe('anchorPoint', () => {
  const b: BBox = { x: 10, y: 20, width: 100, height: 60 };

  it('返回四边中点', () => {
    expect(anchorPoint(b, 'top')).toEqual({ x: 60, y: 20 });
    expect(anchorPoint(b, 'right')).toEqual({ x: 110, y: 50 });
    expect(anchorPoint(b, 'bottom')).toEqual({ x: 60, y: 80 });
    expect(anchorPoint(b, 'left')).toEqual({ x: 10, y: 50 });
  });
});
