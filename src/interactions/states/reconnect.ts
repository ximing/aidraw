import { nodeBBox, snapToBorder } from '../../core/geometry/bbox';
import type { EdgeEndpoint } from '../../core/model/types';
import { currentPage } from '../../core/state/initial';
import type { MachineContext, MachineResult, PointerEvt, ToolState } from '../machine';

type ReconnectingTool = Extract<ToolState, { name: 'reconnecting' }>;

const LABEL = '重连';

/**
 * down 在选中边端点 handle：进入 reconnecting。
 * 手势期间不产事务（预览走 tool.currentWorld），up 时一次 updateEdge 即为单条历史，无需 transient。
 */
export function reconnectOnDown(
  ctx: MachineContext,
  edgeId: string,
  end: 'source' | 'target',
  evt: PointerEvt,
): MachineResult {
  const edge = currentPage(ctx.state).edges[edgeId];
  if (!edge) return { setEditing: null };
  return {
    tool: { name: 'reconnecting', edgeId, end, currentWorld: evt.world },
    setEditing: null,
  };
}

export function reconnectOnMove(tool: ReconnectingTool, evt: PointerEvt): MachineResult {
  return { tool: { ...tool, currentWorld: evt.world } };
}

/**
 * up：落 anchor → 固定锚点端点；落节点本体 → snapToBorder 生成 fx/fy 浮动端点；
 * 其余落点不产事务。重连到 source 自身节点合法（只校验落点）。waypoints 保留（仅替换端点字段）。
 */
export function reconnectOnUp(ctx: MachineContext, tool: ReconnectingTool, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  const page = currentPage(state);
  if (!page.edges[tool.edgeId]) return { tool: { name: 'idle' } };
  const target = evt.target;
  let endpoint: EdgeEndpoint | null = null;
  if (target.kind === 'anchor') {
    endpoint = { nodeId: target.nodeId, anchor: target.anchor };
  } else if (target.kind === 'node') {
    const n = page.nodes[target.id];
    if (n) endpoint = { nodeId: n.id, ...snapToBorder(nodeBBox(n), evt.world) };
  }
  if (!endpoint) return { tool: { name: 'idle' } };
  return {
    tool: { name: 'idle' },
    transactions: [
      {
        steps: [
          {
            kind: 'updateEdge',
            pageId: state.meta.currentPageId,
            id: tool.edgeId,
            attrs: { [tool.end]: endpoint },
          },
        ],
        label: LABEL,
      },
    ],
  };
}
