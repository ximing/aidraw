import type { LineStyle, Point } from '../model/types';
import { pointsToPath, routeEdge, type RouteEndpoint } from './orthogonal';

/**
 * 带 waypoint 的分段路由：waypoints 为空时完全等同 routeEdge（v0.1 行为）；
 * 非空时锚点 → 各 waypoint → 目标锚点逐段正交连接（首尾段带 GAP 引出，中间段 L 形）。
 */
export function routeWithWaypoints(
  s: RouteEndpoint,
  t: RouteEndpoint,
  waypoints: Point[],
): Point[] {
  return routeEdge(s, t, waypoints);
}

/**
 * 统一边路径：EdgeView 与 export 共用。
 * orthogonal/straight = 折线路径；curved = catmull-rom 采样转三次贝塞尔 C 段。
 */
export function edgePath(pts: Point[], lineStyle: LineStyle): string {
  if (lineStyle !== 'curved' || pts.length < 3) return pointsToPath(pts);
  return catmullRomPath(pts);
}

/** 在 index 处插入 waypoint，返回新数组（不改动入参） */
export function insertWaypoint(waypoints: Point[], index: number, p: Point): Point[] {
  const out = waypoints.slice();
  out.splice(index, 0, p);
  return out;
}

/** 折线总长中点（沿路径行走），标签渲染定位用 */
export function pathMidpoint(pts: Point[]): Point {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) total += dist(pts[i], pts[i + 1]);
  let remain = total / 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const seg = dist(pts[i], pts[i + 1]);
    if (remain <= seg && seg > 0) {
      const ratio = remain / seg;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * ratio,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * ratio,
      };
    }
    remain -= seg;
  }
  return pts[pts.length - 1];
}

/**
 * 每个逻辑段（锚点 → w0 → … → 锚点，共 waypoints.length + 1 段）的路径中点，
 * 段中点 handle 定位用。waypoint 按序在 pts 中定位切片；定位失败（异常输入）退化为全路径中点。
 */
export function segmentMidpoints(pts: Point[], waypoints: Point[]): Point[] {
  if (pts.length === 0) return [];
  if (waypoints.length === 0) return [pathMidpoint(pts)];
  const cuts: number[] = [];
  let from = 0;
  for (const w of waypoints) {
    let found = -1;
    for (let i = from; i < pts.length; i++) {
      if (pts[i].x === w.x && pts[i].y === w.y) {
        found = i;
        break;
      }
    }
    if (found === -1) return [pathMidpoint(pts)];
    cuts.push(found);
    from = found + 1;
  }
  const out: Point[] = [];
  let prev = 0;
  for (const c of cuts) {
    out.push(pathMidpoint(pts.slice(prev, c + 1)));
    prev = c;
  }
  out.push(pathMidpoint(pts.slice(prev)));
  return out;
}

function dist(p1: Point, p2: Point): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Catmull-Rom 样条转 SVG path：端点重复补齐，每段转三次贝塞尔
 * `C c1x,c1y c2x,c2y x,y`，标准公式 c1 = p1 + (p2 - p0) / 6，c2 = p2 - (p3 - p1) / 6。
 * 曲线精确经过所有输入点。
 */
export function catmullRomPath(pts: Point[]): string {
  if (pts.length < 2) return pointsToPath(pts);
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`;
  }
  return d;
}
