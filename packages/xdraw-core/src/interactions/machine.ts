import type { AnchorPosition, CropRect, EditorState, HandlePosition, Page, Selection, ShapeNode } from '../core/model/types';
import type { Transaction } from '../core/state/transaction';
import type { Point, Viewport } from '../store/viewport';
import type { BBox } from '../core/geometry/bbox';
import type { Guide } from '../core/geometry/guides';
import { currentPage } from '../core/state/initial';
import { connectOnDown, connectOnMove, connectOnUp } from './states/connect';
import { connectorOnDown } from './states/connector';
import { cropDragOnMove, cropDragOnUp, croppingOnDown } from './states/crop';
import { marqueeOnDown, marqueeOnMove, marqueeOnUp } from './states/marquee';
import { maybeMoveOnMove, maybeMoveOnUp, moveOnDown, moveOnMove, moveOnUp } from './states/move';
import { reconnectOnDown, reconnectOnMove, reconnectOnUp } from './states/reconnect';
import { resizeOnDown, resizeOnMove, resizeOnUp } from './states/resize';
import { rotateOnDown, rotateOnMove, rotateOnUp } from './states/rotate';
import { panOnDown, panOnMove, panOnUp } from './states/spacePan';
import { stylePickOnDown, stylePickStartOnDown } from './states/stylepick';
import {
  edgeMidOnDown,
  waypointDragOnMove,
  waypointDragOnUp,
  waypointOnDoubleClick,
  waypointOnDown,
} from './states/waypoint';

export type { HandlePosition } from '../core/model/types';
export type HitTarget =
  | { kind: 'canvas' }
  | { kind: 'node'; id: string }
  | { kind: 'handle'; handle: HandlePosition }
  | { kind: 'anchor'; nodeId: string; anchor: AnchorPosition }
  | { kind: 'edge'; id: string }
  | { kind: 'waypoint'; edgeId: string; index: number }
  | { kind: 'edgeMid'; edgeId: string; index: number }
  | { kind: 'edgeEndpoint'; edgeId: string; end: 'source' | 'target' }
  | { kind: 'rotateHandle' }
  | { kind: 'cropHandle'; handle: HandlePosition };
export interface PointerEvt {
  world: Point;
  shiftKey: boolean;
  /** Alt 修饰：pointerdown 命中节点/边时进入格式刷吸取样式 */
  altKey?: boolean;
  target: HitTarget;
}
export type ToolState =
  | { name: 'idle' }
  | { name: 'maybeMove'; startWorld: Point }
  | { name: 'moving'; startWorld: Point; originals: Record<string, Point> }
  | { name: 'resizing'; handle: HandlePosition; originals: Record<string, ShapeNode>; groupBBox: BBox }
  | { name: 'marquee'; startWorld: Point; currentWorld: Point }
  | {
      name: 'connecting';
      sourceNodeId: string;
      sourceAnchor: AnchorPosition;
      /** 从节点本体发起的浮动端点（连线工具拖拽；锚点发起时缺省） */
      sourceFloat?: { fx: number; fy: number };
      /** 完成/取消后返回的工具（连线工具停留连线模式） */
      returnTo?: 'connector';
      currentWorld: Point;
    }
  | { name: 'dragWaypoint'; edgeId: string; index: number; originals: Point[] }
  | { name: 'reconnecting'; edgeId: string; end: 'source' | 'target'; currentWorld: Point }
  | { name: 'rotating'; center: Point; startAngle: number; originals: Record<string, number> }
  | { name: 'panning'; startWorld: Point; startViewport: Viewport }
  | { name: 'stylePick'; style: Record<string, unknown> }
  | { name: 'connector' }
  | { name: 'cropping'; nodeId: string }
  | { name: 'cropDragging'; nodeId: string; handle: HandlePosition; startWorld: Point; startCrop: CropRect };
export interface MachineResult {
  tool?: ToolState;
  transactions?: Transaction[];
  beginTransient?: string;
  endTransient?: boolean;
  setEditing?: string | null;
  setEditingEdge?: string | null;
  setGuides?: Guide[];
  /** 抓手平移：直接设置 viewport（viewport 不入历史，无需事务） */
  setViewport?: Viewport;
  /** 格式刷应用成功信号：store 记录时间戳，双击窗口期内抑制进入文本编辑 */
  styleApplied?: boolean;
}
export interface MachineContext {
  state: EditorState;
  tool: ToolState;
  /** 网格吸附开关；undefined 视为开启 */
  snapToGrid?: boolean;
  /** 对齐吸附（智能参考线）开关；undefined 视为开启。只控制对象吸附，网格兜底归 snapToGrid */
  guidesEnabled?: boolean;
  /** Space 按住中：pointerdown 一律进入抓手（吞掉其他手势） */
  spaceDown?: boolean;
  /** 当前 viewport：抓手平移的增量基准 */
  viewport?: Viewport;
  /** 「刚刚应用过格式刷样式」信号（Canvas 按 store 时间戳窗口换算）：双击抑制进入文本编辑 */
  recentStyleApplied?: boolean;
}

/** 进入 moving 的最小位移（世界单位） */
export const MOVE_THRESHOLD = 3;
/** 智能对齐吸附阈值（屏幕像素；调用点按 zoom 换算成世界单位：GUIDE_THRESHOLD_PX / zoom） */
export const GUIDE_THRESHOLD_PX = 5;

export function selectionTr(sel: Selection): Transaction {
  return { steps: [{ kind: 'setSelection', selection: sel }], addToHistory: false };
}

/** groupId 成员扩展：把 ids 中节点所在组的所有成员并入，去重并保持 page.nodeOrder 顺序 */
export function expandWithGroup(page: Page, ids: string[]): string[] {
  const set = new Set<string>();
  for (const id of ids) {
    const node = page.nodes[id];
    if (!node) continue;
    set.add(id);
    if (node.groupId) {
      for (const n of Object.values(page.nodes)) {
        if (n.groupId === node.groupId) set.add(n.id);
      }
    }
  }
  return page.nodeOrder.filter((id) => set.has(id));
}

export function handlePointerDown(ctx: MachineContext, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  const target = evt.target;
  // Space 抓手最优先：吞掉一切目标与激活工具（含 stylePick）
  if (ctx.spaceDown) return panOnDown(ctx, evt);
  // 任何 pointerdown 都结束文本编辑（浮层在画布外，命中这里的点击必然落在编辑节点之外）
  const setEditing: null = null;
  // 格式刷激活态：任何 pointerdown 都由 stylePick 处理（命中应用样式，否则取消）
  if (ctx.tool.name === 'stylePick') return stylePickOnDown(ctx, ctx.tool, evt);
  // 连线工具激活态：节点本体/锚点发起连线，其余落空保持连线模式
  if (ctx.tool.name === 'connector') return connectorOnDown(ctx, evt);
  // 裁剪模式：cropHandle 发起裁剪拖拽；点自身节点保持；其余落点提交退出
  if (ctx.tool.name === 'cropping') return croppingOnDown(ctx, ctx.tool, evt);
  // Alt+点击节点/边：吸取样式进入格式刷（Alt 不参与其他手势，无冲突）
  if (evt.altKey) {
    const picked = stylePickStartOnDown(ctx, evt);
    if (picked) return picked;
  }
  switch (target.kind) {
    case 'node':
      return moveOnDown(ctx, target.id, evt);
    case 'handle':
      return resizeOnDown(ctx, target.handle);
    case 'rotateHandle':
      return rotateOnDown(ctx, evt);
    case 'canvas':
      return marqueeOnDown(evt);
    case 'anchor':
      return connectOnDown(target.nodeId, target.anchor, evt);
    case 'waypoint':
      return waypointOnDown(ctx, target.edgeId, target.index);
    case 'edgeMid':
      return edgeMidOnDown(ctx, target.edgeId, target.index, evt);
    case 'edgeEndpoint':
      return reconnectOnDown(ctx, target.edgeId, target.end, evt);
    case 'cropHandle':
      // 经 cropping 短路分支处理；非裁剪模式不应出现 cropHandle 浮层（防御兜底）
      return { setEditing };
    case 'edge': {
      const cur = state.selection;
      if (evt.shiftKey) {
        const edgeIds = cur.edgeIds.includes(target.id)
          ? cur.edgeIds.filter((i) => i !== target.id)
          : [...cur.edgeIds, target.id];
        return { transactions: [selectionTr({ nodeIds: cur.nodeIds, edgeIds })], setEditing };
      }
      return { transactions: [selectionTr({ nodeIds: [], edgeIds: [target.id] })], setEditing };
    }
  }
}

export function handlePointerMove(ctx: MachineContext, evt: PointerEvt): MachineResult {
  const { tool } = ctx;
  switch (tool.name) {
    case 'maybeMove':
      return maybeMoveOnMove(ctx, tool, evt);
    case 'moving':
      return moveOnMove(ctx, tool, evt);
    case 'resizing':
      return resizeOnMove(ctx, tool, evt);
    case 'marquee':
      return marqueeOnMove(tool, evt);
    case 'connecting':
      return connectOnMove(tool, evt);
    case 'dragWaypoint':
      return waypointDragOnMove(ctx, tool, evt);
    case 'reconnecting':
      return reconnectOnMove(tool, evt);
    case 'rotating':
      return rotateOnMove(ctx, tool, evt);
    case 'panning':
      return panOnMove(ctx, tool, evt);
    case 'cropDragging':
      return cropDragOnMove(ctx, tool, evt);
    case 'idle':
    case 'stylePick':
    case 'connector':
    case 'cropping':
      return {};
  }
}

export function handlePointerUp(ctx: MachineContext, evt: PointerEvt): MachineResult {
  const { tool } = ctx;
  switch (tool.name) {
    case 'maybeMove':
      return maybeMoveOnUp();
    case 'moving':
      return moveOnUp();
    case 'resizing':
      return resizeOnUp();
    case 'marquee':
      return marqueeOnUp(ctx, tool, evt);
    case 'connecting':
      return connectOnUp(ctx, tool, evt);
    case 'dragWaypoint':
      return waypointDragOnUp();
    case 'reconnecting':
      return reconnectOnUp(ctx, tool, evt);
    case 'rotating':
      return rotateOnUp();
    case 'panning':
      return panOnUp();
    case 'cropDragging':
      return cropDragOnUp(tool);
    case 'idle':
    case 'stylePick':
    case 'connector':
    case 'cropping':
      return {};
  }
}

export function handleDoubleClick(ctx: MachineContext, evt: PointerEvt): MachineResult {
  // 格式刷激活态：双击不进入文本编辑（与单击应用样式区分开，避免误进编辑）
  if (ctx.tool.name === 'stylePick') return {};
  // 连线工具激活态：双击不进入文本编辑（连点两下画线不炸出编辑浮层）
  if (ctx.tool.name === 'connector') return {};
  // 裁剪模式：双击提交退出（crop 已逐帧持久化，退出非回滚；回滚走 undo）
  if (ctx.tool.name === 'cropping') return { tool: { name: 'idle' } };
  // 格式刷双击序列：第一次 pointerdown 应用样式后 tool 已回 idle，
  // 紧随的 dblclick 凭「刚刚应用样式」信号同样抑制（stylePick 双击 = 应用样式，不进编辑）
  if (ctx.recentStyleApplied) return {};
  // 节点/边编辑互斥：进入一方即清另一方；锁定节点不进入文字编辑
  if (evt.target.kind === 'node') {
    if (currentPage(ctx.state).nodes[evt.target.id]?.locked) return {};
    return { setEditing: evt.target.id, setEditingEdge: null };
  }
  if (evt.target.kind === 'edge') return { setEditing: null, setEditingEdge: evt.target.id };
  if (evt.target.kind === 'waypoint') return waypointOnDoubleClick(ctx, evt.target.edgeId, evt.target.index);
  return {};
}
