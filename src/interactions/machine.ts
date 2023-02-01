import type { AnchorPosition, EditorState, Page, Selection, ShapeNode } from '../core/model/types';
import { createEdge } from '../core/model/factories';
import type { Step, Transaction } from '../core/state/transaction';
import { currentPage } from '../core/state/initial';
import type { Point } from '../store/viewport';
import { bboxIntersects, nodeBBox, unionBBox, type BBox } from '../core/geometry/bbox';
import { mapBBox, resizeGroup } from '../core/geometry/resize';

export type HandlePosition = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export type HitTarget =
  | { kind: 'canvas' }
  | { kind: 'node'; id: string }
  | { kind: 'handle'; handle: HandlePosition }
  | { kind: 'anchor'; nodeId: string; anchor: AnchorPosition }
  | { kind: 'edge'; id: string };
export interface PointerEvt {
  world: Point;
  shiftKey: boolean;
  target: HitTarget;
}
export type ToolState =
  | { name: 'idle' }
  | { name: 'maybeMove'; startWorld: Point }
  | { name: 'moving'; startWorld: Point; originals: Record<string, Point> }
  | { name: 'resizing'; handle: HandlePosition; originals: Record<string, ShapeNode>; groupBBox: BBox }
  | { name: 'marquee'; startWorld: Point; currentWorld: Point }
  | { name: 'connecting'; sourceNodeId: string; sourceAnchor: AnchorPosition; currentWorld: Point };
export interface MachineResult {
  tool?: ToolState;
  transactions?: Transaction[];
  beginTransient?: string;
  endTransient?: boolean;
  setEditing?: string | null;
}
export interface MachineContext {
  state: EditorState;
  tool: ToolState;
}

/** 进入 moving 的最小位移（世界单位） */
export const MOVE_THRESHOLD = 3;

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

/** 手柄在组框上的初始位置（resizing 无 startWorld，以此推算 dx/dy） */
function handlePoint(box: BBox, handle: HandlePosition): Point {
  const x = handle.includes('w') ? box.x : handle.includes('e') ? box.x + box.width : box.x + box.width / 2;
  const y = handle.includes('n') ? box.y : handle.includes('s') ? box.y + box.height : box.y + box.height / 2;
  return { x, y };
}

export function handlePointerDown(ctx: MachineContext, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  const target = evt.target;
  // 任何 pointerdown 都结束文本编辑（浮层在画布外，命中这里的点击必然落在编辑节点之外）
  const setEditing: null = null;
  switch (target.kind) {
    case 'node': {
      const page = currentPage(state);
      const expanded = expandWithGroup(page, [target.id]);
      const cur = state.selection;
      if (evt.shiftKey) {
        const allIn = expanded.every((id) => cur.nodeIds.includes(id));
        const nodeIds = allIn
          ? cur.nodeIds.filter((id) => !expanded.includes(id))
          : [...cur.nodeIds, ...expanded.filter((id) => !cur.nodeIds.includes(id))];
        return {
          tool: { name: 'maybeMove', startWorld: evt.world },
          transactions: [selectionTr({ nodeIds, edgeIds: cur.edgeIds })],
          setEditing,
        };
      }
      const already =
        cur.edgeIds.length === 0 &&
        expanded.length === cur.nodeIds.length &&
        expanded.every((id) => cur.nodeIds.includes(id));
      if (already) return { tool: { name: 'maybeMove', startWorld: evt.world }, transactions: [], setEditing };
      return {
        tool: { name: 'maybeMove', startWorld: evt.world },
        transactions: [selectionTr({ nodeIds: expanded, edgeIds: [] })],
        setEditing,
      };
    }
    case 'handle': {
      const ids = state.selection.nodeIds;
      if (ids.length === 0) return { setEditing };
      const page = currentPage(state);
      const originals: Record<string, ShapeNode> = {};
      for (const id of ids) {
        const n = page.nodes[id];
        if (n) originals[id] = { ...n };
      }
      const groupBBox = unionBBox(Object.values(originals).map(nodeBBox));
      return {
        tool: { name: 'resizing', handle: target.handle, originals, groupBBox },
        beginTransient: '缩放',
        setEditing,
      };
    }
    case 'canvas':
      return { tool: { name: 'marquee', startWorld: evt.world, currentWorld: evt.world }, setEditing };
    case 'anchor':
      return {
        tool: { name: 'connecting', sourceNodeId: target.nodeId, sourceAnchor: target.anchor, currentWorld: evt.world },
        setEditing,
      };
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
  const { state, tool } = ctx;
  switch (tool.name) {
    case 'maybeMove': {
      const dx = evt.world.x - tool.startWorld.x;
      const dy = evt.world.y - tool.startWorld.y;
      if (Math.hypot(dx, dy) <= MOVE_THRESHOLD) return {};
      const page = currentPage(state);
      const originals: Record<string, Point> = {};
      for (const id of state.selection.nodeIds) {
        const n = page.nodes[id];
        if (n) originals[id] = { x: n.x, y: n.y };
      }
      return { tool: { name: 'moving', startWorld: tool.startWorld, originals }, beginTransient: '移动' };
    }
    case 'moving': {
      const dx = evt.world.x - tool.startWorld.x;
      const dy = evt.world.y - tool.startWorld.y;
      const pageId = state.meta.currentPageId;
      const steps: Step[] = Object.entries(tool.originals).map(([id, p]) => ({
        kind: 'updateNode',
        pageId,
        id,
        attrs: { x: p.x + dx, y: p.y + dy },
      }));
      if (steps.length === 0) return {};
      return { transactions: [{ steps, label: '移动' }] };
    }
    case 'resizing': {
      const start = handlePoint(tool.groupBBox, tool.handle);
      const dx = evt.world.x - start.x;
      const dy = evt.world.y - start.y;
      const newGroup = resizeGroup(tool.groupBBox, tool.handle, dx, dy);
      const pageId = state.meta.currentPageId;
      const steps: Step[] = Object.values(tool.originals).map((orig) => {
        const mapped = mapBBox(nodeBBox(orig), tool.groupBBox, newGroup);
        return {
          kind: 'updateNode',
          pageId,
          id: orig.id,
          attrs: { x: mapped.x, y: mapped.y, width: mapped.width, height: mapped.height },
        };
      });
      if (steps.length === 0) return {};
      return { transactions: [{ steps, label: '缩放' }] };
    }
    case 'marquee':
      return { tool: { ...tool, currentWorld: evt.world } };
    case 'connecting':
      return { tool: { ...tool, currentWorld: evt.world } };
    case 'idle':
      return {};
  }
}

export function handlePointerUp(ctx: MachineContext, evt: PointerEvt): MachineResult {
  const { state, tool } = ctx;
  switch (tool.name) {
    case 'maybeMove':
      return { tool: { name: 'idle' } };
    case 'moving':
    case 'resizing':
      return { tool: { name: 'idle' }, endTransient: true };
    case 'marquee': {
      const page = currentPage(state);
      const a = tool.startWorld;
      const b = evt.world;
      const box: BBox = {
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: Math.abs(a.x - b.x),
        height: Math.abs(a.y - b.y),
      };
      const hits = page.nodeOrder.filter((id) => bboxIntersects(box, nodeBBox(page.nodes[id])));
      let sel: Selection;
      if (evt.shiftKey) {
        const set = new Set([...state.selection.nodeIds, ...hits]);
        sel = { nodeIds: page.nodeOrder.filter((id) => set.has(id)), edgeIds: state.selection.edgeIds };
      } else {
        sel = { nodeIds: hits, edgeIds: [] };
      }
      return { tool: { name: 'idle' }, transactions: [selectionTr(sel)] };
    }
    case 'connecting': {
      const target = evt.target;
      if (target.kind === 'anchor' && target.nodeId !== tool.sourceNodeId) {
        const edge = createEdge(
          { nodeId: tool.sourceNodeId, anchor: tool.sourceAnchor },
          { nodeId: target.nodeId, anchor: target.anchor },
        );
        return {
          tool: { name: 'idle' },
          transactions: [
            { steps: [{ kind: 'insertEdge', pageId: state.meta.currentPageId, edge }], label: '连线' },
            selectionTr({ nodeIds: [], edgeIds: [edge.id] }),
          ],
        };
      }
      return { tool: { name: 'idle' } };
    }
    case 'idle':
      return {};
  }
}

export function handleDoubleClick(_ctx: MachineContext, evt: PointerEvt): MachineResult {
  if (evt.target.kind === 'node') return { setEditing: evt.target.id };
  return {};
}
