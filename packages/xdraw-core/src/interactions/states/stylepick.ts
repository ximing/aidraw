import type { Edge, ShapeNode } from '../../core/model/types';
import { applyStyleSteps, filterStyle, pickStyle, EDGE_STYLE_KEYS } from '../../core/model/style';
import { currentPage } from '../../core/state/initial';
import type { Step } from '../../core/state/transaction';
import type { MachineContext, MachineResult, PointerEvt, ToolState } from '../machine';

type StylePickTool = Extract<ToolState, { name: 'stylePick' }>;

const CANCEL: MachineResult = { tool: { name: 'idle' }, setEditing: null };

/** Alt+pointerdown 命中节点/边 → 吸取样式进入 stylePick；未命中返回 null（走正常手势） */
export function stylePickStartOnDown(ctx: MachineContext, evt: PointerEvt): MachineResult | null {
  const page = currentPage(ctx.state);
  let entity: ShapeNode | Edge | undefined;
  if (evt.target.kind === 'node') entity = page.nodes[evt.target.id];
  else if (evt.target.kind === 'edge') entity = page.edges[evt.target.id];
  if (!entity) return null;
  return { tool: { name: 'stylePick', style: pickStyle(entity) }, setEditing: null };
}

/** stylePick 态 pointerdown：命中节点/边应用样式（同类全键、跨类取交集）并回 idle；其余目标取消 */
export function stylePickOnDown(ctx: MachineContext, tool: StylePickTool, evt: PointerEvt): MachineResult {
  const pageId = ctx.state.meta.currentPageId;
  if (evt.target.kind === 'node') {
    // 锁定节点不可改样式：取消格式刷（与未命中同路径）
    if (currentPage(ctx.state).nodes[evt.target.id]?.locked) return CANCEL;
    const steps = applyStyleSteps(pageId, [evt.target.id], tool.style);
    const first = steps[0];
    if (!first || first.kind !== 'updateNode' || Object.keys(first.attrs).length === 0) return CANCEL;
    return { tool: { name: 'idle' }, setEditing: null, transactions: [{ steps, label: '粘贴样式' }], styleApplied: true };
  }
  if (evt.target.kind === 'edge') {
    const attrs = filterStyle<Omit<Edge, 'id'>>(tool.style, EDGE_STYLE_KEYS);
    if (Object.keys(attrs).length === 0) return CANCEL;
    const steps: Step[] = [{ kind: 'updateEdge', pageId, id: evt.target.id, attrs }];
    return { tool: { name: 'idle' }, setEditing: null, transactions: [{ steps, label: '粘贴样式' }], styleApplied: true };
  }
  return CANCEL;
}
