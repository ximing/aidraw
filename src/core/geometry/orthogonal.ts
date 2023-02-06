import type { AnchorPosition, Point } from '../model/types';
import { anchorPoint, type BBox } from './bbox';

/** 锚点引出段长度 */
const GAP = 20;

const DIR: Record<AnchorPosition, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

function offsetOut(p: Point, anchor: AnchorPosition): Point {
  return { x: p.x + DIR[anchor].x * GAP, y: p.y + DIR[anchor].y * GAP };
}

export interface RouteEndpoint {
  bbox: BBox;
  anchor: AnchorPosition;
}

/**
 * 正交路由：从 s 锚点引出 GAP 段，再按相对位置经 mid-x/mid-y 或 L 形连接到 t。
 * 返回的路径首末点精确等于两锚点，每段均为水平或垂直，且无重复/共线冗余点。
 */
export function routeEdge(s: RouteEndpoint, t: RouteEndpoint): Point[] {
  const a = anchorPoint(s.bbox, s.anchor);
  const b = anchorPoint(t.bbox, t.anchor);
  const aOut = offsetOut(a, s.anchor);
  const bOut = offsetOut(b, t.anchor);
  const horizontal =
    (s.anchor === 'right' && t.anchor === 'left') || (s.anchor === 'left' && t.anchor === 'right');
  const vertical =
    (s.anchor === 'bottom' && t.anchor === 'top') || (s.anchor === 'top' && t.anchor === 'bottom');
  let pts: Point[];
  if (horizontal && (aOut.x <= bOut.x) === (s.anchor === 'right')) {
    const midX = (aOut.x + bOut.x) / 2;
    pts = [a, aOut, { x: midX, y: aOut.y }, { x: midX, y: bOut.y }, bOut, b];
    return dedupePoints(pts);
  }
  if (vertical && (aOut.y <= bOut.y) === (s.anchor === 'bottom')) {
    const midY = (aOut.y + bOut.y) / 2;
    pts = [a, aOut, { x: aOut.x, y: midY }, { x: bOut.x, y: midY }, bOut, b];
    return dedupePoints(pts);
  }
  // fallback L 形，再合并共线点
  return mergeCollinear(dedupePoints([a, aOut, { x: bOut.x, y: aOut.y }, bOut, b]));
}

/** 折线点列转 SVG path d（M 起手，后续 L） */
export function pointsToPath(pts: Point[]): string {
  if (pts.length === 0) return '';
  return `M${pts[0].x},${pts[0].y}` + pts.slice(1).map((p) => ` L${p.x},${p.y}`).join('');
}

/** 去除连续重复点 */
function dedupePoints(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && last.x === p.x && last.y === p.y) continue;
    out.push(p);
  }
  return out;
}

/** 合并中间共线点（路径全部轴对齐，共线即三点同 x 或同 y） */
function mergeCollinear(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    out.push(p);
    while (out.length >= 3) {
      const n = out.length;
      const [p1, p2, p3] = [out[n - 3], out[n - 2], out[n - 1]];
      const collinear = (p1.x === p2.x && p2.x === p3.x) || (p1.y === p2.y && p2.y === p3.y);
      if (!collinear) break;
      out.splice(n - 2, 1);
    }
  }
  return out;
}
