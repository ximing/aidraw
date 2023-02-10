import type { BBox } from './bbox';

/** 对齐参考线：v → 竖线 x=pos；h → 横线 y=pos（世界坐标） */
export interface Guide {
  axis: 'v' | 'h';
  pos: number;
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
    guides.push({ axis: 'v', pos: bx.pos });
  }
  const by = bestOnAxis(moving, others, threshold, 'y');
  if (by) {
    dy = by.diff;
    guides.push({ axis: 'h', pos: by.pos });
  }
  return { guides, dx, dy };
}
