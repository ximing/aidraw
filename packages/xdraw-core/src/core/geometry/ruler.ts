import type { Viewport } from '../../store/viewport';

export interface RulerTick {
  /** 刻度在标尺上的屏幕坐标（px，沿轴方向） */
  screen: number;
  /** 刻度对应的世界坐标文本 */
  label: string;
  /** 每 5 格一个主刻度 */
  major: boolean;
}

/** 相邻刻度的最小屏幕间距（px） */
export const RULER_MIN_SPACING = 60;

const STEP_BASES = [1, 2, 5] as const;
const EPS = 1e-9;

/** 从 [1,2,5]×10^n（不低于 minStep）中选使屏幕间距 ≥ minSpacing 的最小世界步长 */
function pickStep(zoom: number, minSpacing: number, minStep: number): number {
  // 起点略低于理论值，靠循环递增收敛，避免 log10 浮点误差
  let power = Math.floor(Math.log10(minSpacing / zoom)) - 1;
  for (;; power++) {
    for (const base of STEP_BASES) {
      const step = base * 10 ** power;
      // 低于下限的档位直接跳过（点阵网格要求步长为吸附格点整数倍）
      if (step < minStep - EPS) continue;
      if (step * zoom >= minSpacing - EPS) return step;
    }
  }
}

/** 从 [1,2,5]×10^n 中选使屏幕间距 ≥ RULER_MIN_SPACING 的最小世界步长 */
export function pickRulerStep(zoom: number): number {
  return pickStep(zoom, RULER_MIN_SPACING, 0);
}

/** 点阵网格相邻点的最小屏幕间距（px） */
export const GRID_MIN_SPACING = 10;

/** 点阵步长下限：与 store/viewport 的 GRID_SIZE 同值，保证网格点永远落在吸附格点上
 *  （core 不反向依赖 store，故就地声明而非 import） */
const GRID_MIN_STEP = 10;

/** 点阵网格步长：10/20/50/100… 中屏幕间距 ≥ GRID_MIN_SPACING 的最小者；非法 zoom 兜底 10 */
export function pickGridStep(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return GRID_MIN_STEP;
  return pickStep(zoom, GRID_MIN_SPACING, GRID_MIN_STEP);
}

function formatLabel(world: number, step: number): string {
  // 小数步长时按步长精度修约，避免 0.30000000000000004 之类浮点尾巴
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + EPS));
  return String(Number(world.toFixed(decimals)));
}

/**
 * 计算标尺刻度。屏幕 0 处换算回世界坐标，向上取整到步长倍数作为首个刻度，
 * 之后按步长递增，直到超出 lengthPx。
 */
export function computeRulerTicks(vp: Viewport, lengthPx: number, axis: 'x' | 'y'): RulerTick[] {
  const step = pickRulerStep(vp.zoom);
  const worldStart = axis === 'x' ? vp.x : vp.y;
  const firstK = Math.ceil(worldStart / step - EPS);
  const ticks: RulerTick[] = [];
  for (let k = firstK; ; k++) {
    const world = k * step;
    // +0 归一化 -0（worldStart=0 时 k=Math.ceil(-EPS)=-0）
    const screen = (world - worldStart) * vp.zoom + 0;
    if (screen > lengthPx + EPS) break;
    ticks.push({ screen, label: formatLabel(world, step), major: k % 5 === 0 });
  }
  return ticks;
}
