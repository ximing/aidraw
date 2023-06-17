import type { Selection } from '../../core/model/types';
import { currentPage } from '../../core/state/initial';
import { bboxIntersects, nodeBBox, type BBox } from '../../core/geometry/bbox';
import {
  selectionTr,
  type MachineContext,
  type MachineResult,
  type PointerEvt,
  type ToolState,
} from '../machine';

type MarqueeTool = Extract<ToolState, { name: 'marquee' }>;

export function marqueeOnDown(evt: PointerEvt): MachineResult {
  // 任何 pointerdown 都结束文本编辑（浮层在画布外，命中这里的点击必然落在编辑节点之外）
  const setEditing: null = null;
  return { tool: { name: 'marquee', startWorld: evt.world, currentWorld: evt.world }, setEditing };
}

export function marqueeOnMove(tool: MarqueeTool, evt: PointerEvt): MachineResult {
  return { tool: { ...tool, currentWorld: evt.world } };
}

export function marqueeOnUp(ctx: MachineContext, tool: MarqueeTool, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  const page = currentPage(state);
  const a = tool.startWorld;
  const b = evt.world;
  const box: BBox = {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
  // hidden 节点（v4）不参与框选命中（shift 合并路径复用 hits，天然同样排除）
  const hits = page.nodeOrder.filter((id) => !page.nodes[id].hidden && bboxIntersects(box, nodeBBox(page.nodes[id])));
  let sel: Selection;
  if (evt.shiftKey) {
    const set = new Set([...state.selection.nodeIds, ...hits]);
    sel = { nodeIds: page.nodeOrder.filter((id) => set.has(id)), edgeIds: state.selection.edgeIds };
  } else {
    sel = { nodeIds: hits, edgeIds: [] };
  }
  return { tool: { name: 'idle' }, transactions: [selectionTr(sel)] };
}
