import type { AnchorPosition, EdgeEndpoint } from '../../core/model/types';
import { createEdge } from '../../core/model/factories';
import { nodeBBox, snapToBorder } from '../../core/geometry/bbox';
import { currentPage } from '../../core/state/initial';
import {
  selectionTr,
  type MachineContext,
  type MachineResult,
  type PointerEvt,
  type ToolState,
} from '../machine';

type ConnectingTool = Extract<ToolState, { name: 'connecting' }>;

export function connectOnDown(nodeId: string, anchor: AnchorPosition, evt: PointerEvt): MachineResult {
  // 任何 pointerdown 都结束文本编辑（浮层在画布外，命中这里的点击必然落在编辑节点之外）
  const setEditing: null = null;
  return {
    tool: { name: 'connecting', sourceNodeId: nodeId, sourceAnchor: anchor, currentWorld: evt.world },
    setEditing,
  };
}

export function connectOnMove(tool: ConnectingTool, evt: PointerEvt): MachineResult {
  return { tool: { ...tool, currentWorld: evt.world } };
}

/**
 * up：落另一节点 anchor → 固定锚点端点；落另一节点本体 → snapToBorder 生成 fx/fy 浮动端点；
 * 源节点自身（anchor 或本体）与其余落点均取消。
 */
export function connectOnUp(ctx: MachineContext, tool: ConnectingTool, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  const target = evt.target;
  let endpoint: EdgeEndpoint | null = null;
  if (target.kind === 'anchor' && target.nodeId !== tool.sourceNodeId) {
    endpoint = { nodeId: target.nodeId, anchor: target.anchor };
  } else if (target.kind === 'node' && target.id !== tool.sourceNodeId) {
    const n = currentPage(state).nodes[target.id];
    if (n) endpoint = { nodeId: n.id, ...snapToBorder(nodeBBox(n), evt.world) };
  }
  if (!endpoint) return { tool: { name: 'idle' } };
  const edge = createEdge({ nodeId: tool.sourceNodeId, anchor: tool.sourceAnchor }, endpoint);
  return {
    tool: { name: 'idle' },
    transactions: [
      { steps: [{ kind: 'insertEdge', pageId: state.meta.currentPageId, edge }], label: '连线' },
      selectionTr({ nodeIds: [], edgeIds: [edge.id] }),
    ],
  };
}
