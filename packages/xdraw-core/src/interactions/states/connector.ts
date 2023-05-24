import { nodeBBox, snapToBorder } from '../../core/geometry/bbox';
import { currentPage } from '../../core/state/initial';
import type { MachineContext, MachineResult, PointerEvt } from '../machine';
import { connectOnDown } from './connect';

/**
 * 连线工具（持久模式）的 pointerdown：
 * 命中节点本体 → snapToBorder 浮动端点发起连线；命中锚点 → 固定锚点发起；
 * 其余落点（画布/边/handle）不动作——保持连线模式，不触发 marquee/选区。
 * 完成或取消后均回 connector（Esc 或点选择工具退出）。
 */
export function connectorOnDown(ctx: MachineContext, evt: PointerEvt): MachineResult {
  // 任何 pointerdown 都结束文本编辑（与其他手势一致）
  const setEditing: null = null;
  const target = evt.target;
  if (target.kind === 'anchor') {
    return connectOnDown(target.nodeId, target.anchor, evt, { returnTo: 'connector' });
  }
  if (target.kind === 'node') {
    const n = currentPage(ctx.state).nodes[target.id];
    if (!n) return { setEditing };
    const snap = snapToBorder(nodeBBox(n), evt.world);
    return connectOnDown(n.id, snap.anchor, evt, {
      float: { fx: snap.fx, fy: snap.fy },
      returnTo: 'connector',
    });
  }
  return { setEditing };
}
