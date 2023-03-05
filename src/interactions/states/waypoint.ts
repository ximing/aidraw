import { currentPage } from '../../core/state/initial';
import { insertWaypoint } from '../../core/geometry/waypoints';
import type { Point } from '../../core/model/types';
import type { Transaction } from '../../core/state/transaction';
import type { MachineContext, MachineResult, PointerEvt, ToolState } from '../machine';

type DragWaypointTool = Extract<ToolState, { name: 'dragWaypoint' }>;

const LABEL = '移动路径点';

function updateWaypointsTr(ctx: MachineContext, edgeId: string, waypoints: Point[], label: string): Transaction {
  return {
    steps: [{ kind: 'updateEdge', pageId: ctx.state.meta.currentPageId, id: edgeId, attrs: { waypoints } }],
    label,
  };
}

/**
 * down 在段中点 handle：在该段位置插入 waypoint 并立即进入拖拽。
 * segIndex 即 waypoints 数组的插入下标（overlay 按逻辑段编号，范围 0..waypoints.length，越界夹紧）。
 * originals 快照拖拽前的 waypoints；整个手势包在 transient 中合并为一条历史。
 */
export function edgeMidOnDown(
  ctx: MachineContext,
  edgeId: string,
  segIndex: number,
  evt: PointerEvt,
): MachineResult {
  const edge = currentPage(ctx.state).edges[edgeId];
  if (!edge) return { setEditing: null };
  const index = Math.min(Math.max(segIndex, 0), edge.waypoints.length);
  const waypoints = insertWaypoint(edge.waypoints, index, evt.world);
  return {
    tool: { name: 'dragWaypoint', edgeId, index, originals: edge.waypoints },
    beginTransient: LABEL,
    transactions: [updateWaypointsTr(ctx, edgeId, waypoints, LABEL)],
    setEditing: null,
  };
}

/** down 在已有 waypoint 菱形上：进入拖拽（不插入，move 时替换 index 项） */
export function waypointOnDown(ctx: MachineContext, edgeId: string, index: number): MachineResult {
  const edge = currentPage(ctx.state).edges[edgeId];
  if (!edge) return { setEditing: null };
  return {
    tool: { name: 'dragWaypoint', edgeId, index, originals: edge.waypoints },
    beginTransient: LABEL,
    setEditing: null,
  };
}

/** 拖拽中：替换 index 项为当前世界坐标（不吸附网格），全程处于 down 开启的 transient 内 */
export function waypointDragOnMove(ctx: MachineContext, tool: DragWaypointTool, evt: PointerEvt): MachineResult {
  const edge = currentPage(ctx.state).edges[tool.edgeId];
  if (!edge || tool.index >= edge.waypoints.length) return {};
  const waypoints = edge.waypoints.map((p, i) => (i === tool.index ? evt.world : p));
  return { transactions: [updateWaypointsTr(ctx, tool.edgeId, waypoints, LABEL)] };
}

export function waypointDragOnUp(): MachineResult {
  return { tool: { name: 'idle' }, endTransient: true };
}

/** 双击 waypoint 菱形：删除该点（独立历史条目，不在 transient 内） */
export function waypointOnDoubleClick(ctx: MachineContext, edgeId: string, index: number): MachineResult {
  const edge = currentPage(ctx.state).edges[edgeId];
  if (!edge) return {};
  const waypoints = edge.waypoints.filter((_, i) => i !== index);
  return { transactions: [updateWaypointsTr(ctx, edgeId, waypoints, '删除路径点')] };
}
