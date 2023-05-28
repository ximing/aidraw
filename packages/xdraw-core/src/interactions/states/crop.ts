import { applyCropDrag, DEFAULT_CROP } from '../../core/geometry/crop';
import { currentPage } from '../../core/state/initial';
import type { MachineContext, MachineResult, PointerEvt, ToolState } from '../machine';

type CroppingTool = Extract<ToolState, { name: 'cropping' }>;
type CropDraggingTool = Extract<ToolState, { name: 'cropDragging' }>;

/**
 * 裁剪模式 pointerdown：cropHandle 发起裁剪拖拽（单条 '裁剪' transient）；
 * 点自身节点保持模式；节点已被删防御性退出；其余落点提交退出——
 * crop 在拖拽中逐帧持久化，退出不是回滚（回滚走 undo）。
 */
export function croppingOnDown(ctx: MachineContext, tool: CroppingTool, evt: PointerEvt): MachineResult {
  // 任何 pointerdown 都结束文本编辑（与其他手势一致）
  const setEditing: null = null;
  const node = currentPage(ctx.state).nodes[tool.nodeId];
  if (!node?.image) return { tool: { name: 'idle' }, setEditing };
  if (evt.target.kind === 'cropHandle') {
    return {
      tool: {
        name: 'cropDragging',
        nodeId: tool.nodeId,
        handle: evt.target.handle,
        startWorld: evt.world,
        startCrop: node.image.crop ?? DEFAULT_CROP,
      },
      beginTransient: '裁剪',
      setEditing,
    };
  }
  if (evt.target.kind === 'node' && evt.target.id === tool.nodeId) return { setEditing };
  return { tool: { name: 'idle' }, setEditing };
}

/** 裁剪拖拽：世界位移换算分数位移（crop 区域被放大到节点显示矩形：dFrac = dWorld × crop/显示尺寸），
 *  逐帧整体替换 image 对象——updateNode 浅合并，mutation 会污染 undo 的原 crop 引用 */
export function cropDragOnMove(ctx: MachineContext, tool: CropDraggingTool, evt: PointerEvt): MachineResult {
  const node = currentPage(ctx.state).nodes[tool.nodeId];
  if (!node?.image) return {};
  const dFracX = (evt.world.x - tool.startWorld.x) * (tool.startCrop.width / node.width);
  const dFracY = (evt.world.y - tool.startWorld.y) * (tool.startCrop.height / node.height);
  const crop = applyCropDrag(tool.startCrop, tool.handle, dFracX, dFracY);
  return {
    transactions: [
      {
        steps: [
          {
            kind: 'updateNode',
            pageId: ctx.state.meta.currentPageId,
            id: tool.nodeId,
            attrs: { image: { ...node.image, crop } },
          },
        ],
        label: '裁剪',
      },
    ],
  };
}

/** 裁剪拖拽抬起：提交 transient 并回裁剪模式（可继续拖其他手柄） */
export function cropDragOnUp(tool: CropDraggingTool): MachineResult {
  return { tool: { name: 'cropping', nodeId: tool.nodeId }, endTransient: true };
}
