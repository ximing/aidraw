import type { Page } from '../../core/model/types';
import type { Step } from '../../core/state/transaction';
import { currentPage } from '../../core/state/initial';
import type { Point } from '../../store/viewport';
import { GRID_SIZE } from '../../store/viewport';
import { nodeBBox, unionBBox, type BBox } from '../../core/geometry/bbox';
import { computeGuides, computeSpacingGuides, type Guide, type GuideSnap } from '../../core/geometry/guides';
import {
  GUIDE_THRESHOLD_PX,
  MOVE_THRESHOLD,
  expandWithGroup,
  selectionTr,
  type MachineContext,
  type MachineResult,
  type PointerEvt,
  type ToolState,
} from '../machine';
import { unlockedOnly } from '../../core/model/lock';

type MaybeMoveTool = Extract<ToolState, { name: 'maybeMove' }>;
type MovingTool = Extract<ToolState, { name: 'moving' }>;

/** 页面中不在 moving originals 内的可见节点 bbox 列表（吸附参照物；hidden 不作参照，resize 复用本函数同样生效） */
export function otherBBoxes(page: Page, movingIds: Record<string, unknown>): BBox[] {
  const out: BBox[] = [];
  for (const id of page.nodeOrder) {
    if (id in movingIds) continue;
    const n = page.nodes[id];
    if (n && !n.hidden) out.push(nodeBBox(n));
  }
  return out;
}

export function moveOnDown(ctx: MachineContext, nodeId: string, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  // 任何 pointerdown 都结束文本编辑（浮层在画布外，命中这里的点击必然落在编辑节点之外）
  const setEditing: null = null;
  const page = currentPage(state);
  const expanded = expandWithGroup(page, [nodeId]);
  const cur = state.selection;
  if (evt.shiftKey) {
    const allIn = expanded.every((id) => cur.nodeIds.includes(id));
    const nodeIds = allIn
      ? cur.nodeIds.filter((id) => !expanded.includes(id))
      : [...cur.nodeIds, ...expanded.filter((id) => !cur.nodeIds.includes(id))];
    return {
      tool: { name: 'maybeMove', startWorld: evt.world },
      transactions: [selectionTr({ nodeIds, edgeIds: cur.edgeIds })],
      setEditing,
    };
  }
  const already =
    cur.edgeIds.length === 0 &&
    expanded.length === cur.nodeIds.length &&
    expanded.every((id) => cur.nodeIds.includes(id));
  if (already) return { tool: { name: 'maybeMove', startWorld: evt.world }, transactions: [], setEditing };
  return {
    tool: { name: 'maybeMove', startWorld: evt.world },
    transactions: [selectionTr({ nodeIds: expanded, edgeIds: [] })],
    setEditing,
  };
}

export function maybeMoveOnMove(ctx: MachineContext, tool: MaybeMoveTool, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  const dx = evt.world.x - tool.startWorld.x;
  const dy = evt.world.y - tool.startWorld.y;
  if (Math.hypot(dx, dy) <= MOVE_THRESHOLD) return {};
  const page = currentPage(state);
  // 锁定过滤：混合选区只动未锁成员；全部锁定时永不进入 moving（停在 maybeMove，抬起回 idle）
  const movable = unlockedOnly(page, state.selection.nodeIds);
  if (movable.length === 0) return {};
  const originals: Record<string, Point> = {};
  for (const id of movable) {
    const n = page.nodes[id];
    if (n) originals[id] = { x: n.x, y: n.y };
  }
  return { tool: { name: 'moving', startWorld: tool.startWorld, originals }, beginTransient: '移动' };
}

export function moveOnMove(ctx: MachineContext, tool: MovingTool, evt: PointerEvt): MachineResult {
  const { state } = ctx;
  let dx = evt.world.x - tool.startWorld.x;
  let dy = evt.world.y - tool.startWorld.y;
  const page = currentPage(state);
  const pageId = state.meta.currentPageId;
  let guides: Guide[] = [];
  const movingBoxes: BBox[] = [];
  for (const [id, p] of Object.entries(tool.originals)) {
    const n = page.nodes[id];
    if (n) movingBoxes.push({ x: p.x + dx, y: p.y + dy, width: n.width, height: n.height });
  }
  if (movingBoxes.length > 0) {
    const movingBBox = unionBBox(movingBoxes);
    // 阈值按屏幕像素定义，换算成世界单位（zoom 缺省 1）
    const threshold = GUIDE_THRESHOLD_PX / (ctx.viewport?.zoom ?? 1);
    // 对象吸附优先（guidesEnabled 关闭时跳过）；未命中 guide 的轴再按开关做网格吸附
    let snap: GuideSnap = { guides: [], dx: 0, dy: 0 };
    if (ctx.guidesEnabled !== false) {
      const others = otherBBoxes(page, tool.originals);
      snap = computeGuides(movingBBox, others, threshold);
      const hasV = snap.guides.some((g) => g.axis === 'v');
      const hasH = snap.guides.some((g) => g.axis === 'h');
      if (!hasV || !hasH) {
        // align 未命中的轴补等间距吸附（基于 align 修正后的位置）；v1 仅 move 接入，resize 不接
        const corrected: BBox = { ...movingBBox, x: movingBBox.x + snap.dx, y: movingBBox.y + snap.dy };
        const sp = computeSpacingGuides(corrected, others, threshold, { x: !hasV, y: !hasH });
        snap = { guides: [...snap.guides, ...sp.guides], dx: snap.dx + sp.dx, dy: snap.dy + sp.dy };
      }
    }
    guides = snap.guides;
    dx += snap.dx;
    dy += snap.dy;
    if (ctx.snapToGrid !== false) {
      if (snap.dx === 0) dx += Math.round(movingBBox.x / GRID_SIZE) * GRID_SIZE - movingBBox.x;
      if (snap.dy === 0) dy += Math.round(movingBBox.y / GRID_SIZE) * GRID_SIZE - movingBBox.y;
    }
  }
  const steps: Step[] = Object.entries(tool.originals).map(([id, p]) => ({
    kind: 'updateNode',
    pageId,
    id,
    attrs: { x: p.x + dx, y: p.y + dy },
  }));
  if (steps.length === 0) return {};
  return { transactions: [{ steps, label: '移动' }], setGuides: guides };
}

export function maybeMoveOnUp(): MachineResult {
  return { tool: { name: 'idle' } };
}

export function moveOnUp(): MachineResult {
  return { tool: { name: 'idle' }, endTransient: true, setGuides: [] };
}
