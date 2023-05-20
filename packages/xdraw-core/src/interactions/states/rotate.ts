import type { Step } from '../../core/state/transaction';
import { currentPage } from '../../core/state/initial';
import { normalizeAngle } from '../../core/model/factories';
import type { Point } from '../../store/viewport';
import type { MachineContext, MachineResult, PointerEvt, ToolState } from '../machine';

type RotatingTool = Extract<ToolState, { name: 'rotating' }>;

/** 指针相对 center 的 atan2 角（度，正右为 0°，顺时针为正） */
export function angleOf(center: Point, p: Point): number {
  return (Math.atan2(p.y - center.y, p.x - center.x) * 180) / Math.PI;
}

export function rotateOnDown(ctx: MachineContext, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  // 任何 pointerdown 都结束文本编辑（浮层在画布外，命中这里的点击必然落在编辑节点之外）
  const setEditing: null = null;
  // 多选旋转本期不做：rotateHandle 仅单选时出现
  const ids = state.selection.nodeIds;
  if (ids.length !== 1) return { setEditing };
  const node = currentPage(state).nodes[ids[0]];
  // 锁定节点不可旋转（rotateHandle 已对锁定节点隐藏，此处纵深防御）
  if (!node || node.locked) return { setEditing };
  const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
  return {
    tool: {
      name: 'rotating',
      center,
      startAngle: angleOf(center, evt.world),
      originals: { [node.id]: node.rotation },
    },
    beginTransient: '旋转',
    setEditing,
  };
}

export function rotateOnMove(ctx: MachineContext, tool: RotatingTool, evt: PointerEvt): MachineResult {
  const pageId = ctx.state.meta.currentPageId;
  const steps: Step[] = Object.entries(tool.originals).map(([id, original]) => {
    let deg = original + (angleOf(tool.center, evt.world) - tool.startAngle);
    if (evt.shiftKey) deg = Math.round(deg / 15) * 15;
    return { kind: 'updateNode', pageId, id, attrs: { rotation: normalizeAngle(deg) } };
  });
  return { transactions: [{ steps, label: '旋转' }] };
}

export function rotateOnUp(): MachineResult {
  return { tool: { name: 'idle' }, endTransient: true };
}
