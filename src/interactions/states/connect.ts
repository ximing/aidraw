import type { AnchorPosition } from '../../core/model/types';
import { createEdge } from '../../core/model/factories';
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

export function connectOnUp(ctx: MachineContext, tool: ConnectingTool, evt: PointerEvt): MachineResult {
  const { state } = ctx;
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
