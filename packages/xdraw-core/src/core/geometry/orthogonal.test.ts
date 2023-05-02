import { describe, it, expect } from 'vitest';
import { pointsToPath, routeEdge } from './orthogonal';
import { anchorPoint } from './bbox';
import type { AnchorPosition } from '../model/types';

function expectOrthogonal(pts: { x: number; y: number }[]) {
  for (let i = 1; i < pts.length; i++) {
    expect(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y).toBe(true);
  }
}

describe('routeEdge', () => {
  const A = { bbox: { x: 0, y: 0, width: 100, height: 60 }, anchor: 'right' as const };
  const B = { bbox: { x: 300, y: 200, width: 100, height: 60 }, anchor: 'left' as const };

  it('起终点精确等于锚点', () => {
    const pts = routeEdge(A, B);
    expect(pts[0]).toEqual(anchorPoint(A.bbox, 'right'));
    expect(pts[pts.length - 1]).toEqual(anchorPoint(B.bbox, 'left'));
  });

  it('每一段都是水平或垂直', () => {
    const pts = routeEdge(A, B);
    expectOrthogonal(pts);
  });

  it('right→left 且间距足够时经中间 x 走 5 段', () => {
    const pts = routeEdge(A, B);
    expect(pts).toHaveLength(6); // a, aOut, mid1, mid2, bOut, b
    // 中段竖线位于两引出点之间的 mid-x
    expect(pts[2].x).toBe(200);
    expect(pts[3].x).toBe(200);
  });

  it('bottom→top 且间距足够时经中间 y 走 5 段', () => {
    const S = { bbox: { x: 0, y: 0, width: 100, height: 60 }, anchor: 'bottom' as const };
    const T = { bbox: { x: 300, y: 200, width: 100, height: 60 }, anchor: 'top' as const };
    const pts = routeEdge(S, T);
    expect(pts).toHaveLength(6);
    expect(pts[2].y).toBe(130); // (80 + 180) / 2
    expect(pts[3].y).toBe(130);
    expectOrthogonal(pts);
  });

  it('left→right 且 a 在 b 右侧时经中间 x', () => {
    const S = { bbox: { x: 300, y: 0, width: 100, height: 60 }, anchor: 'left' as const };
    const T = { bbox: { x: 0, y: 200, width: 100, height: 60 }, anchor: 'right' as const };
    const pts = routeEdge(S, T);
    expect(pts).toHaveLength(6);
    expect(pts[0]).toEqual({ x: 300, y: 30 });
    expect(pts[pts.length - 1]).toEqual({ x: 100, y: 230 });
    expectOrthogonal(pts);
  });

  it('right→right 走 L 形 fallback（合并共线点后）', () => {
    const S = { bbox: { x: 0, y: 0, width: 100, height: 60 }, anchor: 'right' as const };
    const T = { bbox: { x: 300, y: 200, width: 100, height: 60 }, anchor: 'right' as const };
    const pts = routeEdge(S, T);
    // a→aOut→corner 共线，aOut 被合并
    expect(pts).toEqual([
      { x: 100, y: 30 },
      { x: 420, y: 30 },
      { x: 420, y: 230 },
      { x: 400, y: 230 },
    ]);
  });

  it('right→left 但间距不足（aOut 越过 bOut）走 fallback', () => {
    const S = { bbox: { x: 0, y: 0, width: 100, height: 60 }, anchor: 'right' as const };
    const T = { bbox: { x: 105, y: 200, width: 100, height: 60 }, anchor: 'left' as const };
    const pts = routeEdge(S, T);
    expect(pts[0]).toEqual({ x: 100, y: 30 });
    expect(pts[pts.length - 1]).toEqual({ x: 105, y: 230 });
    expectOrthogonal(pts);
  });

  it('同行等高 right→right 合并共线点为直线', () => {
    const S = { bbox: { x: 0, y: 0, width: 100, height: 60 }, anchor: 'right' as const };
    const T = { bbox: { x: 300, y: 0, width: 100, height: 60 }, anchor: 'right' as const };
    const pts = routeEdge(S, T);
    expect(pts).toEqual([
      { x: 100, y: 30 },
      { x: 400, y: 30 },
    ]);
  });

  it('所有锚点组合均正交且起终点正确', () => {
    const anchors: AnchorPosition[] = ['top', 'right', 'bottom', 'left'];
    const sBox = { x: 0, y: 0, width: 100, height: 60 };
    const tBox = { x: 300, y: 200, width: 100, height: 60 };
    for (const sa of anchors) {
      for (const ta of anchors) {
        const pts = routeEdge({ bbox: sBox, anchor: sa }, { bbox: tBox, anchor: ta });
        expect(pts[0]).toEqual(anchorPoint(sBox, sa));
        expect(pts[pts.length - 1]).toEqual(anchorPoint(tBox, ta));
        expectOrthogonal(pts);
      }
    }
  });
});

describe('pointsToPath', () => {
  it('空点列返回空字符串', () => {
    expect(pointsToPath([])).toBe('');
  });

  it('单点只有 M 指令', () => {
    expect(pointsToPath([{ x: 10, y: 20 }])).toBe('M10,20');
  });

  it('多点生成 M 后接 L 指令', () => {
    expect(
      pointsToPath([
        { x: 100, y: 30 },
        { x: 200, y: 30 },
        { x: 200, y: 230 },
      ]),
    ).toBe('M100,30 L200,30 L200,230');
  });
});
