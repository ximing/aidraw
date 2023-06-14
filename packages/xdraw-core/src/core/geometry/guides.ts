import type { BBox } from './bbox';

/**
 * 参考线（世界坐标）：
 * - kind 'align'：对象吸附对齐线，pos 为线位置（v → 竖线 x=pos；h → 横线 y=pos），渲染贯穿全画布
 * - kind 'spacing'：等间距指示线，只画间隙段。axis 表示吸附发生的轴（'v' = x 轴方向），
 *   pos 为交叉轴位置（moving 吸附后的交叉轴中心），from/to 为间隙段在主轴上的起止，gap 为间隙宽
 */
export interface Guide {
  axis: 'v' | 'h';
  pos: number;
  kind: 'align' | 'spacing';
  /** kind=spacing：间隙段在主轴上的起点 */
  from?: number;
  /** kind=spacing：间隙段在主轴上的终点 */
  to?: number;
  /** kind=spacing：间隙宽度（标签数据，世界单位） */
  gap?: number;
}

export interface GuideSnap {
  guides: Guide[];
  dx: number;
  dy: number;
}

/** 盒在指定轴上的三条候选线：[起点, 中心, 终点] */
function lines(b: BBox, axis: 'x' | 'y'): number[] {
  return axis === 'x'
    ? [b.x, b.x + b.width / 2, b.x + b.width]
    : [b.y, b.y + b.height / 2, b.y + b.height];
}

function bestOnAxis(moving: BBox, others: BBox[], threshold: number, axis: 'x' | 'y'): { diff: number; pos: number } | null {
  const mLines = lines(moving, axis);
  let best: { diff: number; pos: number } | null = null;
  for (const o of others) {
    for (const ol of lines(o, axis)) {
      for (const ml of mLines) {
        const diff = ol - ml;
        if (Math.abs(diff) <= threshold && (best === null || Math.abs(diff) < Math.abs(best.diff))) {
          best = { diff, pos: ol };
        }
      }
    }
  }
  return best;
}

/**
 * 智能对齐：比较 moving 的 [左/顶, 中心, 右/底] 与每个 other 的同三条线，
 * 每轴取 |diff| 最小且 ≤ threshold（世界单位）的候选；
 * dx/dy 为使 moving 吸附到该线的修正量，guides 为命中的线。
 */
export function computeGuides(moving: BBox, others: BBox[], threshold: number): GuideSnap {
  const guides: Guide[] = [];
  let dx = 0;
  let dy = 0;
  const bx = bestOnAxis(moving, others, threshold, 'x');
  if (bx) {
    dx = bx.diff;
    guides.push({ axis: 'v', pos: bx.pos, kind: 'align' });
  }
  const by = bestOnAxis(moving, others, threshold, 'y');
  if (by) {
    dy = by.diff;
    guides.push({ axis: 'h', pos: by.pos, kind: 'align' });
  }
  return { guides, dx, dy };
}

/** 等间距候选命中的间隙段（主轴起止 + 间隙宽） */
interface SpacingSeg {
  from: number;
  to: number;
  gap: number;
}

const startOf = (b: BBox, axis: 'x' | 'y'): number => (axis === 'x' ? b.x : b.y);
const sizeOf = (b: BBox, axis: 'x' | 'y'): number => (axis === 'x' ? b.width : b.height);
const endOf = (b: BBox, axis: 'x' | 'y'): number => startOf(b, axis) + sizeOf(b, axis);

/**
 * 单轴等间距判定：把 others 按主轴排序，枚举相邻盒对（gap = 后盒.start - 前盒.end，仅 gap > 0）：
 * 1. 居中：moving 放入该间隙后左右间隙相等（gap > moving 尺寸才可放下）→ 目标 = 前.end + (gap - mSize)/2
 * 2. 等距：moving 贴盒对左/右侧，使新间隙 = 该既有 gap → 目标 = 前.start - gap - mSize / 后.end + gap
 * 取 |diff| ≤ threshold 的最小者；segs 为构成相等关系的间隙段（参照段 + 新段）。
 * 复杂度：排序 O(N log N) + 相邻对枚举 O(N)。
 */
function spacingOnAxis(
  moving: BBox,
  others: BBox[],
  threshold: number,
  axis: 'x' | 'y',
): { diff: number; segs: SpacingSeg[] } | null {
  const sorted = [...others].sort((a, b) => startOf(a, axis) - startOf(b, axis) || endOf(a, axis) - endOf(b, axis));
  const mSize = sizeOf(moving, axis);
  const mStart = startOf(moving, axis);
  let best: { diff: number; segs: SpacingSeg[] } | null = null;
  const consider = (target: number, segs: SpacingSeg[]): void => {
    const diff = target - mStart;
    if (Math.abs(diff) <= threshold && (best === null || Math.abs(diff) < Math.abs(best.diff))) {
      best = { diff, segs };
    }
  };
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    const sa = startOf(a, axis);
    const ea = endOf(a, axis);
    const sb = startOf(b, axis);
    const eb = endOf(b, axis);
    const g = sb - ea;
    if (g <= 0) continue;
    const ref: SpacingSeg = { from: ea, to: sb, gap: g };
    if (g > mSize) {
      // 居中：左右间隙各为 half
      const half = (g - mSize) / 2;
      const target = ea + half;
      consider(target, [
        { from: ea, to: target, gap: half },
        { from: target + mSize, to: sb, gap: half },
      ]);
    }
    // 等距：贴 a 左侧（新间隙 [sa - g, sa]）/ 贴 b 右侧（新间隙 [eb, eb + g]）
    consider(sa - g - mSize, [ref, { from: sa - g, to: sa, gap: g }]);
    consider(eb + g, [ref, { from: eb, to: eb + g, gap: g }]);
  }
  return best;
}

/**
 * 等间距吸附：moving 与相邻节点的间距等于另一处已有间距（或落入两节点间隙的等分点）时吸附。
 * axes 控制参与判定的轴（调用方对 align 已命中的轴传 false，实现 align 优先）；
 * 每轴至多一条吸附（|diff| 最小者）。guides 的 pos 取吸附后的交叉轴中心。
 */
export function computeSpacingGuides(
  moving: BBox,
  others: BBox[],
  threshold: number,
  axes: { x: boolean; y: boolean } = { x: true, y: true },
): GuideSnap {
  const sx = axes.x ? spacingOnAxis(moving, others, threshold, 'x') : null;
  const sy = axes.y ? spacingOnAxis(moving, others, threshold, 'y') : null;
  const dx = sx?.diff ?? 0;
  const dy = sy?.diff ?? 0;
  const cx = moving.x + moving.width / 2 + dx;
  const cy = moving.y + moving.height / 2 + dy;
  const guides: Guide[] = [];
  for (const s of sx?.segs ?? []) guides.push({ axis: 'v', pos: cy, kind: 'spacing', from: s.from, to: s.to, gap: s.gap });
  for (const s of sy?.segs ?? []) guides.push({ axis: 'h', pos: cx, kind: 'spacing', from: s.from, to: s.to, gap: s.gap });
  return { guides, dx, dy };
}
