import type { Viewport } from '../../store/viewport';
import type { MachineContext, MachineResult, PointerEvt, ToolState } from '../machine';

type PanTool = Extract<ToolState, { name: 'panning' }>;

const FALLBACK_VIEWPORT: Viewport = { x: 0, y: 0, zoom: 1 };

/**
 * Space 按住时任何 pointerdown 都被抓手吞掉：进入 panning，不产生事务/选中。
 * 与其他 pointerdown 一致地结束文本编辑。
 */
export function panOnDown(ctx: MachineContext, evt: PointerEvt): MachineResult {
  const setEditing: null = null;
  return {
    tool: { name: 'panning', startWorld: evt.world, startViewport: ctx.viewport ?? FALLBACK_VIEWPORT },
    setEditing,
  };
}

/**
 * 增量平移：抓取的世界点跟随光标。
 * evt.world 由渲染层用当前 viewport 换算，vp_new = vp_cur + (startWorld - evt.world)，
 * 逐步收敛且稳定（抓取点到达光标下后增量归零）；不产生事务、不入历史。
 */
export function panOnMove(ctx: MachineContext, tool: PanTool, evt: PointerEvt): MachineResult {
  const vp = ctx.viewport ?? tool.startViewport;
  return {
    setViewport: {
      x: vp.x + (tool.startWorld.x - evt.world.x),
      y: vp.y + (tool.startWorld.y - evt.world.y),
      zoom: vp.zoom,
    },
  };
}

export function panOnUp(): MachineResult {
  return { tool: { name: 'idle' } };
}
