import { describe, it, expect } from 'vitest';
import { computeGuides, computeSpacingGuides } from './guides';
import type { BBox } from './bbox';

const box = (x: number, y: number, width = 100, height = 100): BBox => ({ x, y, width, height });

describe('computeGuides', () => {
  it('左对左：dx 为吸附修正量，产出竖直 guide', () => {
    // moving 左边缘 103，other 左边缘 100 → diff = -3 ≤ threshold 5
    const r = computeGuides(box(103, 300), [box(100, 0)], 5);
    expect(r.dx).toBe(-3);
    expect(r.dy).toBe(0);
    expect(r.guides).toEqual([{ axis: 'v', pos: 100, kind: 'align' }]);
  });

  it('中心对中心：水平与垂直中心同时吸附', () => {
    // moving 92x92 中心 (150, 150)，other 中心 (150, 150) → diff 0；左右边缘 diff ±4 不及中心
    const r = computeGuides(box(104, 104, 92, 92), [box(100, 100)], 5);
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
    expect(r.guides).toEqual([
      { axis: 'v', pos: 150, kind: 'align' },
      { axis: 'h', pos: 150, kind: 'align' },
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
    expect(r.guides).toEqual([{ axis: 'v', pos: 200, kind: 'align' }]);
  });

  it('多个 other：取全局最小 |diff| 的候选', () => {
    // moving 左 104：other1 左 100（diff -4），other2 左 102（diff -2）→ 取 other2
    const r = computeGuides(box(104, 300), [box(100, 0), box(102, 500)], 5);
    expect(r.dx).toBe(-2);
    expect(r.guides).toEqual([{ axis: 'v', pos: 102, kind: 'align' }]);
  });

  it('顶对顶（水平线）：dy 修正，产出水平 guide', () => {
    const r = computeGuides(box(300, 96), [box(0, 100)], 5);
    expect(r.dy).toBe(4);
    expect(r.dx).toBe(0);
    expect(r.guides).toEqual([{ axis: 'h', pos: 100, kind: 'align' }]);
  });

  it('无 other 时不吸附', () => {
    const r = computeGuides(box(103, 103), [], 5);
    expect(r).toEqual({ guides: [], dx: 0, dy: 0 });
  });

  it('恰好等于 threshold 也吸附（含边界）', () => {
    const r = computeGuides(box(105, 300), [box(100, 0)], 5);
    expect(r.dx).toBe(-5);
    expect(r.guides).toEqual([{ axis: 'v', pos: 100, kind: 'align' }]);
  });
});

describe('computeSpacingGuides', () => {
  it('三等分居中吸附：moving 放入两盒间隙的等分点', () => {
    // A x:0..100，B x:400..500，间隙 300；moving 100 宽 → 等分点 x=200（左右各 100）
    // moving 在 x=203（diff -3 ≤ 5）→ 吸附到 200
    const r = computeSpacingGuides(box(203, 500), [box(0, 0), box(400, 0)], 5);
    expect(r.dx).toBe(-3);
    expect(r.dy).toBe(0);
    expect(r.guides).toEqual([
      { axis: 'v', pos: 550, kind: 'spacing', from: 100, to: 200, gap: 100 },
      { axis: 'v', pos: 550, kind: 'spacing', from: 300, to: 400, gap: 100 },
    ]);
  });

  it('与既有 gap 等距吸附（贴在右侧）', () => {
    // A x:0..100，B x:200..300，既有 gap 100；moving 贴 B 右侧使新 gap = 100 → x=400
    // moving 在 x=403（diff -3）→ 吸附到 400；guides = 参照段 + 新段
    const r = computeSpacingGuides(box(403, 500), [box(0, 0), box(200, 0)], 5);
    expect(r.dx).toBe(-3);
    expect(r.guides).toEqual([
      { axis: 'v', pos: 550, kind: 'spacing', from: 100, to: 200, gap: 100 },
      { axis: 'v', pos: 550, kind: 'spacing', from: 300, to: 400, gap: 100 },
    ]);
  });

  it('与既有 gap 等距吸附（贴在左侧）', () => {
    // 同上布局；moving 贴 A 左侧使新 gap = 100 → x=-200；moving 在 x=-197（diff -3）
    const r = computeSpacingGuides(box(-197, 500), [box(0, 0), box(200, 0)], 5);
    expect(r.dx).toBe(-3);
    expect(r.guides).toEqual([
      { axis: 'v', pos: 550, kind: 'spacing', from: 100, to: 200, gap: 100 },
      { axis: 'v', pos: 550, kind: 'spacing', from: -100, to: 0, gap: 100 },
    ]);
  });

  it('阈值外不吸附', () => {
    // 等分点 x=200，moving 在 x=209（diff -9 > 5）
    const r = computeSpacingGuides(box(209, 500), [box(0, 0), box(400, 0)], 5);
    expect(r).toEqual({ guides: [], dx: 0, dy: 0 });
  });

  it('axes 关闭的轴不产生 spacing（align 优先的接入口）', () => {
    // 与居中用例同布局，但 x 轴被调用方关闭（align 已命中）→ 不吸附
    const r = computeSpacingGuides(box(203, 500), [box(0, 0), box(400, 0)], 5, { x: false, y: true });
    expect(r).toEqual({ guides: [], dx: 0, dy: 0 });
  });

  it('双轴同时吸附：两轴各自取到等分点', () => {
    // A(0,0)、B(400,0)、C(0,400)：x 间隙 300（A/C → B），y 间隙 300（A/B → C）
    // moving (203,197) → x 等分点 200（diff -3），y 等分点 200（diff +3）
    // 交叉轴 pos 用吸附后中心：x 段 y = 197+50+3 = 250；y 段 x = 203+50-3 = 250
    const r = computeSpacingGuides(box(203, 197), [box(0, 0), box(400, 0), box(0, 400)], 5);
    expect(r.dx).toBe(-3);
    expect(r.dy).toBe(3);
    expect(r.guides).toEqual([
      { axis: 'v', pos: 250, kind: 'spacing', from: 100, to: 200, gap: 100 },
      { axis: 'v', pos: 250, kind: 'spacing', from: 300, to: 400, gap: 100 },
      { axis: 'h', pos: 250, kind: 'spacing', from: 100, to: 200, gap: 100 },
      { axis: 'h', pos: 250, kind: 'spacing', from: 300, to: 400, gap: 100 },
    ]);
  });

  it('空 others / 单 other 不产生 spacing', () => {
    expect(computeSpacingGuides(box(203, 500), [], 5)).toEqual({ guides: [], dx: 0, dy: 0 });
    expect(computeSpacingGuides(box(203, 500), [box(0, 0)], 5)).toEqual({ guides: [], dx: 0, dy: 0 });
  });

  it('重叠/相接盒对（gap ≤ 0）不产生 spacing', () => {
    // A x:0..100，B x:100..200 → gap = 0，跳过
    expect(computeSpacingGuides(box(203, 500), [box(0, 0), box(100, 0)], 5)).toEqual({
      guides: [],
      dx: 0,
      dy: 0,
    });
    // 重叠：B x:50..150 → gap = -50，跳过
    expect(computeSpacingGuides(box(203, 500), [box(0, 0), box(50, 0)], 5)).toEqual({
      guides: [],
      dx: 0,
      dy: 0,
    });
  });
});
