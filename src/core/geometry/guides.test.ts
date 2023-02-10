import { describe, it, expect } from 'vitest';
import { computeGuides } from './guides';
import type { BBox } from './bbox';

const box = (x: number, y: number, width = 100, height = 100): BBox => ({ x, y, width, height });

describe('computeGuides', () => {
  it('左对左：dx 为吸附修正量，产出竖直 guide', () => {
    // moving 左边缘 103，other 左边缘 100 → diff = -3 ≤ threshold 5
    const r = computeGuides(box(103, 300), [box(100, 0)], 5);
    expect(r.dx).toBe(-3);
    expect(r.dy).toBe(0);
    expect(r.guides).toEqual([{ axis: 'v', pos: 100 }]);
  });

  it('中心对中心：水平与垂直中心同时吸附', () => {
    // moving 92x92 中心 (150, 150)，other 中心 (150, 150) → diff 0；左右边缘 diff ±4 不及中心
    const r = computeGuides(box(104, 104, 92, 92), [box(100, 100)], 5);
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
    expect(r.guides).toEqual([
      { axis: 'v', pos: 150 },
      { axis: 'h', pos: 150 },
    ]);
  });

  it('超过 threshold 不吸附：无 guide，修正量为 0', () => {
    // moving 左边缘 107，other 左边缘 100 → diff = 7 > 5
    const r = computeGuides(box(107, 300), [box(100, 0)], 5);
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
    expect(r.guides).toEqual([]);
  });

  it('多端取最近：左边缘与右边缘同时候选时取 |diff| 更小者', () => {
    // moving (104, 300, 98x100)：左 104 vs other 左 100（diff -4），
    // 中心 153 vs 150（diff -3），右 202 vs other 右 200（diff -2 最近）→ 右对右
    const r = computeGuides(box(104, 300, 98), [box(100, 0)], 5);
    expect(r.dx).toBe(-2);
    expect(r.guides).toEqual([{ axis: 'v', pos: 200 }]);
  });

  it('多个 other：取全局最小 |diff| 的候选', () => {
    // moving 左 104：other1 左 100（diff -4），other2 左 102（diff -2）→ 取 other2
    const r = computeGuides(box(104, 300), [box(100, 0), box(102, 500)], 5);
    expect(r.dx).toBe(-2);
    expect(r.guides).toEqual([{ axis: 'v', pos: 102 }]);
  });

  it('顶对顶（水平线）：dy 修正，产出水平 guide', () => {
    const r = computeGuides(box(300, 96), [box(0, 100)], 5);
    expect(r.dy).toBe(4);
    expect(r.dx).toBe(0);
    expect(r.guides).toEqual([{ axis: 'h', pos: 100 }]);
  });

  it('无 other 时不吸附', () => {
    const r = computeGuides(box(103, 103), [], 5);
    expect(r).toEqual({ guides: [], dx: 0, dy: 0 });
  });

  it('恰好等于 threshold 也吸附（含边界）', () => {
    const r = computeGuides(box(105, 300), [box(100, 0)], 5);
    expect(r.dx).toBe(-5);
    expect(r.guides).toEqual([{ axis: 'v', pos: 100 }]);
  });
});
