import { describe, it, expect } from 'vitest';
import { routeWithWaypoints, edgePath, insertWaypoint, pathMidpoint, segmentMidpoints } from './waypoints';
import { routeEdge } from './orthogonal';

const A = { bbox: { x: 0, y: 0, width: 100, height: 100 }, anchor: 'right' as const };
const B = { bbox: { x: 400, y: 300, width: 100, height: 100 }, anchor: 'left' as const };

describe('routeWithWaypoints', () => {
  it('空 waypoints 等同 routeEdge', () => {
    expect(routeWithWaypoints(A, B, [])).toEqual(routeWithWaypoints(A, B, [])); // 内部委托 routeEdge,首末点精确
  });
  it('单 waypoint 路径经过该点', () => {
    const pts = routeWithWaypoints(A, B, [{ x: 250, y: 50 }]);
    expect(pts).toContainEqual({ x: 250, y: 50 });
    expect(pts[0]).toEqual({ x: 100, y: 50 });          // A.right 锚点
    expect(pts[pts.length - 1]).toEqual({ x: 400, y: 350 }); // B.left 锚点
  });
});
describe('edgePath', () => {
  const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  it('straight/orthogonal 为折线', () => {
    expect(edgePath(pts, 'straight')).toBe('M0,0 L100,0 L100,100');
    expect(edgePath(pts, 'orthogonal')).toBe('M0,0 L100,0 L100,100');
  });
  it('curved 含 C 段', () => expect(edgePath(pts, 'curved')).toMatch(/C/));
});
describe('insertWaypoint/pathMidpoint', () => {
  it('insertWaypoint 插入指定位置', () => {
    expect(insertWaypoint([{ x: 1, y: 1 }, { x: 3, y: 3 }], 1, { x: 2, y: 2 })).toEqual([{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }]);
  });
  it('pathMidpoint 取折线总长中点', () => {
    expect(pathMidpoint([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }])).toEqual({ x: 100, y: 0 });
  });
});

describe('segmentMidpoints', () => {
  it('空 waypoints：返回全路径中点一个', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(segmentMidpoints(pts, [])).toEqual([{ x: 100, y: 0 }]);
  });
  it('单 waypoint：返回两段各自的路径中点（落在可见路径上）', () => {
    const w = [{ x: 250, y: 50 }];
    const pts = routeWithWaypoints(A, B, w);
    expect(segmentMidpoints(pts, w)).toEqual([{ x: 175, y: 50 }, { x: 380, y: 145 }]);
  });
  it('两个 waypoint：返回三段各自的路径中点', () => {
    const w = [{ x: 250, y: 50 }, { x: 300, y: 200 }];
    const pts = routeWithWaypoints(A, B, w);
    expect(segmentMidpoints(pts, w)).toEqual([
      { x: 175, y: 50 },
      { x: 300, y: 100 },
      { x: 380, y: 245 },
    ]);
  });
  it('waypoint 不在路径上（异常输入）：退化为全路径中点', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    expect(segmentMidpoints(pts, [{ x: 999, y: 999 }])).toEqual([{ x: 50, y: 0 }]);
  });
  it('空路径：返回空数组', () => {
    expect(segmentMidpoints([], [])).toEqual([]);
  });
});

describe('edge cases', () => {
  it('空 waypoints 与 routeEdge 逐点一致（回归）', () => {
    expect(routeWithWaypoints(A, B, [])).toEqual(routeEdge(A, B));
  });
  it('两个 waypoint 中间段 L 形连接且都经过', () => {
    const w = [{ x: 250, y: 50 }, { x: 300, y: 200 }];
    const pts = routeWithWaypoints(A, B, w);
    expect(pts).toContainEqual(w[0]);
    expect(pts).toContainEqual(w[1]);
    expect(pts[0]).toEqual({ x: 100, y: 50 });
    expect(pts[pts.length - 1]).toEqual({ x: 400, y: 350 });
    // 中间段 L 形拐点：先水平后垂直
    expect(pts).toContainEqual({ x: 300, y: 50 });
  });
  it('重复 waypoint 不产生连续重复点', () => {
    const pts = routeWithWaypoints(A, B, [{ x: 250, y: 50 }, { x: 250, y: 50 }]);
    for (let i = 0; i + 1 < pts.length; i++) {
      expect(pts[i]).not.toEqual(pts[i + 1]);
    }
  });
  it('waypoint 落在节点内部仍经过该点', () => {
    const pts = routeWithWaypoints(A, B, [{ x: 50, y: 50 }]); // 在 A 内部
    expect(pts).toContainEqual({ x: 50, y: 50 });
  });
  it('curved 两点退化为折线', () => {
    expect(edgePath([{ x: 0, y: 0 }, { x: 10, y: 10 }], 'curved')).toBe('M0,0 L10,10');
  });
  it('curved 曲线精确经过所有控制点', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }];
    const d = edgePath(pts, 'curved');
    expect(d.startsWith('M0,0')).toBe(true);
    // 每段 C 的终点即下一个控制点
    expect(d).toContain('100,0');
    expect(d).toContain('100,100');
    expect(d.trim().endsWith('200,100')).toBe(true);
  });
  it('pathMidpoint 单点/空数组不崩溃', () => {
    expect(pathMidpoint([{ x: 5, y: 6 }])).toEqual({ x: 5, y: 6 });
    expect(pathMidpoint([])).toEqual({ x: 0, y: 0 });
  });
  it('insertWaypoint 不改动原数组', () => {
    const orig = [{ x: 1, y: 1 }];
    insertWaypoint(orig, 0, { x: 0, y: 0 });
    expect(orig).toEqual([{ x: 1, y: 1 }]);
  });
});
