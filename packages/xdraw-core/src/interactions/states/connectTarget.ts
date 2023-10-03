import type { EdgeEndpoint, Point, ShapeNode } from '../../core/model/types';
import { anchorPoint, endpointFloat, nodeBBox, snapToBorder } from '../../core/geometry/bbox';
import type { RouteEndpoint } from '../../core/geometry/orthogonal';
import { routeWithWaypoints } from '../../core/geometry/waypoints';
import type { HitTarget } from '../machine';

/**
 * 松手时的目标端点。连线预览和 connect/reconnect 的 up 共用，
 * 过程中的路径才和落下后的边是同一条。
 * rejectNodeId：连线不能落回源节点（重连不传，允许落回自身）。
 */
export function resolveDropEndpoint(
  nodes: Record<string, ShapeNode>,
  target: HitTarget,
  world: Point,
  rejectNodeId?: string,
): EdgeEndpoint | null {
  if (target.kind === 'anchor') {
    if (target.nodeId === rejectNodeId || !nodes[target.nodeId]) return null;
    return { nodeId: target.nodeId, anchor: target.anchor };
  }
  if (target.kind === 'node') {
    if (target.id === rejectNodeId) return null;
    const n = nodes[target.id];
    if (!n) return null;
    return { nodeId: n.id, ...snapToBorder(nodeBBox(n), world) };
  }
  return null;
}

/** 指针还没落到节点上：把光标当成零尺寸端点，进入方向朝向固定端，路由规则与正式边相同 */
function freeEndpoint(from: Point, cursor: Point): RouteEndpoint {
  const dx = cursor.x - from.x;
  const dy = cursor.y - from.y;
  const anchor = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'left' : 'right') : (dy >= 0 ? 'top' : 'bottom');
  return { bbox: { x: cursor.x, y: cursor.y, width: 0, height: 0 }, anchor };
}

/**
 * 预览路径。movingIsSource 为真时移动的是起点（重连源端），否则移动的是终点。
 * 命中节点时端点与松手结果一致；未命中时活动端停在光标，仍走同一套路由。
 */
export function previewRoutePoints(
  fixed: RouteEndpoint,
  nodes: Record<string, ShapeNode>,
  hit: HitTarget,
  cursor: Point,
  waypoints: Point[],
  movingIsSource: boolean,
  rejectNodeId?: string,
): Point[] {
  const dropped = resolveDropEndpoint(nodes, hit, cursor, rejectNodeId);
  const droppedNode = dropped ? nodes[dropped.nodeId] : undefined;
  const moving: RouteEndpoint =
    dropped && droppedNode
      ? { bbox: nodeBBox(droppedNode), anchor: dropped.anchor, float: endpointFloat(dropped) }
      : freeEndpoint(anchorPoint(fixed.bbox, fixed.anchor, fixed.float), cursor);
  const source = movingIsSource ? moving : fixed;
  const target = movingIsSource ? fixed : moving;
  return routeWithWaypoints(source, target, waypoints);
}
