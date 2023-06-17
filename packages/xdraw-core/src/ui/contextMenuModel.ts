import type { EditorStoreApi } from '../store/editorStore';
import { currentPage } from '../core/state/initial';
import { createId } from '../core/model/factories';
import type { LineStyle, ShapeNode } from '../core/model/types';
import type { Step } from '../core/state/transaction';
import type { HitTarget } from '../interactions/machine';
import { alignNodes, distributeNodes, type AlignMode } from '../core/geometry/align';
import { lockSteps, unlockedOnly } from '../core/model/lock';
import {
  serializeSelection,
  instantiateClipboard,
  writeClipboard,
  readClipboard,
} from '../store/clipboard';

export interface MenuItem {
  id: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  /** 快捷键提示（仅展示，右对齐 11px --text-secondary）；键位以 useKeyboard resolveShortcut 为准 */
  shortcut?: string;
  children?: MenuItem[];
  action?: () => void;
}

/** 分组分隔线项（v0.6 M4）：渲染为 MenuSeparator，不参与键盘高亮/选择 */
export interface MenuSeparatorEntry {
  kind: 'separator';
}

/** 菜单条目：普通项或分隔线 */
export type MenuEntry = MenuItem | MenuSeparatorEntry;

export function isSeparator(entry: MenuEntry): entry is MenuSeparatorEntry {
  return 'kind' in entry && entry.kind === 'separator';
}

const SEP: MenuSeparatorEntry = { kind: 'separator' };

export interface MenuBuildContext {
  kind: 'node' | 'edge' | 'canvas';
  canPaste: boolean;
  isGrouped: boolean;
  multiCount: number;
}

/**
 * 右键命中归一：waypoint/段中点/端点 handle 归到所属边；anchor 归到所属节点；
 * resize/rotate handle 不携带节点 id（只随选中节点渲染），归到当前选中节点。
 */
export function normalizeMenuTarget(raw: HitTarget, selectedNodeId: string | null): HitTarget {
  switch (raw.kind) {
    case 'waypoint':
    case 'edgeMid':
    case 'edgeEndpoint':
      return { kind: 'edge', id: raw.edgeId };
    case 'anchor':
      return { kind: 'node', id: raw.nodeId };
    case 'handle':
    case 'rotateHandle':
      return selectedNodeId ? { kind: 'node', id: selectedNodeId } : { kind: 'canvas' };
    case 'cropHandle':
      // 裁剪手柄属于裁剪模式自身语境，右键不弹节点菜单，归画布
      return { kind: 'canvas' };
    default:
      return raw;
  }
}

// ---- 动作：全部复用 useKeyboard / PropertiesPanel 的既有 dispatch 组合 ----
// 与 handleKeyDown 同理：调用时从 store.getState() 读最新状态，变更走 Transaction
// 这些动作同时被命令面板（commands.ts）消费，保持唯一实现

export function doCopy(api: EditorStoreApi): void {
  const store = api.getState();
  if (store.state.selection.nodeIds.length === 0) return;
  const json = serializeSelection(store.state);
  writeClipboard(json);
  store.resetPasteCount();
  navigator.clipboard?.writeText(json).catch(() => {});
}

export function doPaste(api: EditorStoreApi): void {
  const store = api.getState();
  const json = readClipboard();
  if (!json) return;
  const steps = instantiateClipboard(json, store.nextPasteOffset(), store.state.meta.currentPageId);
  if (steps.length > 0) store.dispatch({ steps, label: '粘贴' });
}

export function doDelete(api: EditorStoreApi): void {
  const store = api.getState();
  const { nodeIds, edgeIds } = store.state.selection;
  if (nodeIds.length === 0 && edgeIds.length === 0) return;
  const pageId = store.state.meta.currentPageId;
  // 锁定节点不可删（边不受节点锁定影响）
  const deletable = unlockedOnly(currentPage(store.state), nodeIds);
  if (deletable.length === 0 && edgeIds.length === 0) return;
  store.dispatch({
    steps: [
      { kind: 'deleteNodes', pageId, ids: deletable },
      { kind: 'deleteEdges', pageId, ids: edgeIds },
    ],
    label: '删除',
  });
}

export function doSelectAll(api: EditorStoreApi): void {
  const store = api.getState();
  const page = currentPage(store.state);
  // hidden 节点（v4）不参与全选；边不受节点 hidden 影响
  store.dispatch({
    steps: [{ kind: 'setSelection', selection: { nodeIds: page.nodeOrder.filter((id) => !page.nodes[id]?.hidden), edgeIds: [...page.edgeOrder] } }],
    addToHistory: false,
  });
}

export function doGroup(api: EditorStoreApi): void {
  const store = api.getState();
  // 锁定节点不可改 groupId（组合即修改）
  const groupable = unlockedOnly(currentPage(store.state), store.state.selection.nodeIds);
  if (groupable.length < 2) return;
  const pageId = store.state.meta.currentPageId;
  const groupId = createId();
  const steps: Step[] = groupable.map((id) => ({ kind: 'updateNode', pageId, id, attrs: { groupId } }));
  store.dispatch({ steps, label: '组合' });
}

function doUngroup(api: EditorStoreApi): void {
  const store = api.getState();
  const pageId = store.state.meta.currentPageId;
  const page = currentPage(store.state);
  const grouped = unlockedOnly(page, store.state.selection.nodeIds).filter((id) => page.nodes[id]?.groupId != null);
  if (grouped.length === 0) return;
  const steps: Step[] = grouped.map((id) => ({ kind: 'updateNode', pageId, id, attrs: { groupId: null } }));
  store.dispatch({ steps, label: '取消组合' });
}

/** 锁定/解锁当前选区（组成员批量；单条历史） */
export function doLock(api: EditorStoreApi, locked: boolean): void {
  const store = api.getState();
  const steps = lockSteps(currentPage(store.state), store.state.selection.nodeIds, locked);
  if (steps.length > 0) store.dispatch({ steps, label: locked ? '锁定' : '解锁' });
}

export function doReorder(api: EditorStoreApi, to: 'front' | 'back' | 'forward' | 'backward', label: string): void {
  const store = api.getState();
  const { nodeIds } = store.state.selection;
  if (nodeIds.length === 0) return;
  store.dispatch({
    steps: [{ kind: 'reorderNodes', pageId: store.state.meta.currentPageId, ids: nodeIds, to }],
    label,
  });
}

function selectedNodes(api: EditorStoreApi): { pageId: string; nodes: ShapeNode[] } {
  const store = api.getState();
  const page = currentPage(store.state);
  // 对齐/分布是位置修改：锁定节点不参与（其余节点照常对齐）
  const nodes = store.state.selection.nodeIds
    .map((id) => page.nodes[id])
    .filter((n): n is ShapeNode => n !== undefined && !n.locked);
  return { pageId: store.state.meta.currentPageId, nodes };
}

// 与 PropertiesPanel.applyUpdates 相同：对齐/分布均为单条 Transaction，一次撤销还原
export function doAlign(api: EditorStoreApi, mode: AlignMode): void {
  const { pageId, nodes } = selectedNodes(api);
  const updates = alignNodes(nodes, mode);
  if (updates.length === 0) return;
  api.getState().dispatch({
    steps: updates.map((u) => ({ kind: 'updateNode' as const, pageId, id: u.id, attrs: u.attrs })),
    label: '对齐',
  });
}

export function doDistribute(api: EditorStoreApi, axis: 'h' | 'v'): void {
  const { pageId, nodes } = selectedNodes(api);
  if (nodes.length < 3) return; // 分布至少需 3 个节点（与面板/菜单禁用条件一致）
  const updates = distributeNodes(nodes, axis);
  if (updates.length === 0) return;
  api.getState().dispatch({
    steps: updates.map((u) => ({ kind: 'updateNode' as const, pageId, id: u.id, attrs: u.attrs })),
    label: '分布',
  });
}

function doSetLineStyle(api: EditorStoreApi, lineStyle: LineStyle): void {
  const store = api.getState();
  const pageId = store.state.meta.currentPageId;
  const steps: Step[] = store.state.selection.edgeIds.map((id) => ({
    kind: 'updateEdge',
    pageId,
    id,
    attrs: { lineStyle },
  }));
  if (steps.length > 0) store.dispatch({ steps, label: '修改边样式' });
}

function doAddEdgeLabel(api: EditorStoreApi): void {
  const store = api.getState();
  const edgeId = store.state.selection.edgeIds[0];
  if (edgeId) store.setEditingEdge(edgeId);
}

const ZORDER_ITEMS: { to: 'front' | 'forward' | 'backward' | 'back'; label: string }[] = [
  { to: 'front', label: '置顶' },
  { to: 'forward', label: '上移一层' },
  { to: 'backward', label: '下移一层' },
  { to: 'back', label: '置底' },
];

export const ALIGN_ITEMS: { mode: AlignMode; label: string }[] = [
  { mode: 'left', label: '左对齐' },
  { mode: 'centerX', label: '水平居中' },
  { mode: 'right', label: '右对齐' },
  { mode: 'top', label: '顶对齐' },
  { mode: 'centerY', label: '垂直居中' },
  { mode: 'bottom', label: '底对齐' },
];

const LINE_STYLE_ITEMS: { value: LineStyle; label: string }[] = [
  { value: 'orthogonal', label: '正交' },
  { value: 'straight', label: '直线' },
  { value: 'curved', label: '曲线' },
];

/** 菜单结构纯函数：按命中类型与选区状态生成菜单项；动作在点击时执行。
 *  语义边界插分隔线（v0.6 M4）：剪贴板 | 组织（组合/层级/对齐）| 锁定 | 删除 */
export function buildMenu(api: EditorStoreApi, ctx: MenuBuildContext): MenuEntry[] {
  // 快捷键提示与 resolveShortcut 实际绑定一一对应（⌘ = Cmd/Ctrl；⌫ = Delete/Backspace）
  const paste: MenuItem = { id: 'paste', label: '粘贴', shortcut: '⌘V', disabled: !ctx.canPaste, action: () => doPaste(api) };
  const del: MenuItem = { id: 'delete', label: '删除', shortcut: '⌫', danger: true, action: () => doDelete(api) };

  if (ctx.kind === 'canvas') {
    return [paste, { id: 'selectAll', label: '全选', shortcut: '⌘A', action: () => doSelectAll(api) }];
  }

  if (ctx.kind === 'edge') {
    return [
      { id: 'addLabel', label: '添加标签', action: () => doAddEdgeLabel(api) },
      {
        id: 'lineStyle',
        label: '线型',
        children: LINE_STYLE_ITEMS.map((o) => ({
          id: `lineStyle-${o.value}`,
          label: o.label,
          action: () => doSetLineStyle(api, o.value),
        })),
      },
      SEP,
      del,
    ];
  }

  // node
  const items: MenuEntry[] = [{ id: 'copy', label: '复制', shortcut: '⌘C', action: () => doCopy(api) }, paste, SEP];
  if (ctx.multiCount >= 2) items.push({ id: 'group', label: '组合', shortcut: '⌘G', action: () => doGroup(api) });
  if (ctx.isGrouped) items.push({ id: 'ungroup', label: '取消组合', shortcut: '⌘⇧G', action: () => doUngroup(api) });
  items.push({
    id: 'zorder',
    label: '层级',
    children: ZORDER_ITEMS.map((z) => ({
      id: z.to,
      label: z.label,
      action: () => doReorder(api, z.to, z.label),
    })),
  });
  if (ctx.multiCount >= 2) {
    items.push({
      id: 'align',
      label: '对齐',
      children: [
        ...ALIGN_ITEMS.map((a) => ({ id: `align-${a.mode}`, label: a.label, action: () => doAlign(api, a.mode) })),
        { id: 'distribute-h', label: '水平分布', disabled: ctx.multiCount < 3, action: () => doDistribute(api, 'h') },
        { id: 'distribute-v', label: '垂直分布', disabled: ctx.multiCount < 3, action: () => doDistribute(api, 'v') },
      ],
    });
  }
  // 锁定/解锁：选区含未锁节点给「锁定」，含已锁节点给「解锁」（混合选区两者都出现）
  {
    const store = api.getState();
    const page = currentPage(store.state);
    const selected = store.state.selection.nodeIds
      .map((id) => page.nodes[id])
      .filter((n): n is ShapeNode => n !== undefined);
    const lockItems: MenuEntry[] = [];
    if (selected.some((n) => !n.locked)) lockItems.push({ id: 'lock', label: '锁定', action: () => doLock(api, true) });
    if (selected.some((n) => n.locked)) lockItems.push({ id: 'unlock', label: '解锁', action: () => doLock(api, false) });
    if (lockItems.length > 0) items.push(SEP, ...lockItems);
  }
  items.push(SEP, del);
  return items;
}
