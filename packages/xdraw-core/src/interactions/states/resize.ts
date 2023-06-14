import type { HandlePosition, ShapeNode } from '../../core/model/types';
import type { Step } from '../../core/state/transaction';
import { currentPage } from '../../core/state/initial';
import type { Point } from '../../store/viewport';
import { GRID_SIZE } from '../../store/viewport';
import { nodeBBox, unionBBox, type BBox } from '../../core/geometry/bbox';
import { mapBBox, resizeGroup } from '../../core/geometry/resize';
import { computeGuides, type Guide, type GuideSnap } from '../../core/geometry/guides';
import {
  GUIDE_THRESHOLD_PX,
  type MachineContext,
  type MachineResult,
  type PointerEvt,
  type ToolState,
} from '../machine';
import { otherBBoxes } from './move';

type ResizingTool = Extract<ToolState, { name: 'resizing' }>;

/** 手柄在组框上的初始位置（resizing 无 startWorld，以此推算 dx/dy） */
function handlePoint(box: BBox, handle: HandlePosition): Point {
  const x = handle.includes('w') ? box.x : handle.includes('e') ? box.x + box.width : box.x + box.width / 2;
  const y = handle.includes('n') ? box.y : handle.includes('s') ? box.y + box.height : box.y + box.height / 2;
  return { x, y };
}

/** resizing 吸附：只对正在移动的边做对象吸附（静止边不参与）；threshold 为世界单位 */
function resizeEdgeSnap(box: BBox, handle: HandlePosition, others: BBox[], threshold: number): GuideSnap {
  let dx = 0;
  let dy = 0;
  const guides: Guide[] = [];
  if (handle.includes('e') || handle.includes('w')) {
    const edgeX = handle.includes('e') ? box.x + box.width : box.x;
    const r = computeGuides({ x: edgeX, y: box.y, width: 0, height: box.height }, others, threshold);
    dx = r.dx;
    guides.push(...r.guides.filter((g) => g.axis === 'v'));
  }
  if (handle.includes('n') || handle.includes('s')) {
    const edgeY = handle.includes('s') ? box.y + box.height : box.y;
    const r = computeGuides({ x: box.x, y: edgeY, width: box.width, height: 0 }, others, threshold);
    dy = r.dy;
    guides.push(...r.guides.filter((g) => g.axis === 'h'));
  }
  return { guides, dx, dy };
}

export function resizeOnDown(ctx: MachineContext, handle: HandlePosition): MachineResult {
  const { state } = ctx;
  // 任何 pointerdown 都结束文本编辑（浮层在画布外，命中这里的点击必然落在编辑节点之外）
  const setEditing: null = null;
  const ids = state.selection.nodeIds;
  if (ids.length === 0) return { setEditing };
  const page = currentPage(state);
  // 任一选中节点锁定即整体禁止缩放（混合选区的 handle 已隐藏，此处纵深防御）
  if (ids.some((id) => page.nodes[id]?.locked)) return { setEditing };
  const originals: Record<string, ShapeNode> = {};
  for (const id of ids) {
    const n = page.nodes[id];
    if (n) originals[id] = { ...n };
  }
  const groupBBox = unionBBox(Object.values(originals).map(nodeBBox));
  return {
    tool: { name: 'resizing', handle, originals, groupBBox },
    beginTransient: '缩放',
    setEditing,
  };
}

export function resizeOnMove(ctx: MachineContext, tool: ResizingTool, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  const start = handlePoint(tool.groupBBox, tool.handle);
  let dx = evt.world.x - start.x;
  let dy = evt.world.y - start.y;
  const page = currentPage(state);
  const first = resizeGroup(tool.groupBBox, tool.handle, dx, dy);
  // 阈值按屏幕像素定义，换算成世界单位（zoom 缺省 1）
  const threshold = GUIDE_THRESHOLD_PX / (ctx.viewport?.zoom ?? 1);
  // 对象吸附优先（guidesEnabled 关闭时跳过）；未命中 guide 的轴再按开关做网格兜底
  const snap: GuideSnap =
    ctx.guidesEnabled === false
      ? { guides: [], dx: 0, dy: 0 }
      : resizeEdgeSnap(first, tool.handle, otherBBoxes(page, tool.originals), threshold);
  dx += snap.dx;
  dy += snap.dy;
  if (ctx.snapToGrid !== false) {
    // 网格兜底只取整正在移动的边（静止边不参与，与对象吸附同约束）
    if ((tool.handle.includes('e') || tool.handle.includes('w')) && snap.dx === 0) {
      const b = resizeGroup(tool.groupBBox, tool.handle, dx, dy);
      const edgeX = tool.handle.includes('e') ? b.x + b.width : b.x;
      dx += Math.round(edgeX / GRID_SIZE) * GRID_SIZE - edgeX;
    }
    if ((tool.handle.includes('n') || tool.handle.includes('s')) && snap.dy === 0) {
      const b = resizeGroup(tool.groupBBox, tool.handle, dx, dy);
      const edgeY = tool.handle.includes('s') ? b.y + b.height : b.y;
      dy += Math.round(edgeY / GRID_SIZE) * GRID_SIZE - edgeY;
    }
  }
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
  return { transactions: [{ steps, label: '缩放' }], setGuides: snap.guides };
}

export function resizeOnUp(): MachineResult {
  return { tool: { name: 'idle' }, endTransient: true, setGuides: [] };
}
