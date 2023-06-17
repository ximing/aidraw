import { useEffect } from 'react';
import { useEditorConfig, useEditorStoreApi, type EditorConfig } from '../editor/context';
import type { EditorStoreApi } from '../store/editorStore';
import { currentPage } from '../core/state/initial';
import { createId } from '../core/model/factories';
import type { Step } from '../core/state/transaction';
import {
  serializeSelection,
  instantiateClipboard,
  writeClipboard,
  readClipboard,
} from '../store/clipboard';
import { isActiveInstance } from '../editor/activeInstance';
import { unlockedOnly } from '../core/model/lock';

export type ShortcutCommand =
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'delete' }
  | { type: 'copy' }
  | { type: 'paste' }
  | { type: 'duplicate' }
  | { type: 'selectAll' }
  | { type: 'group' }
  | { type: 'ungroup' }
  | { type: 'palette' }
  | { type: 'docDrawer' }
  | { type: 'help' }
  | { type: 'escape' }
  | { type: 'nudge'; dx: number; dy: number };

export interface ShortcutKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

const ARROWS: Record<string, { dx: number; dy: number }> = {
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
};

/** 纯映射：键盘事件 → 命令；不识别返回 null */
export function resolveShortcut(e: ShortcutKeyEvent): ShortcutCommand | null {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (mod) {
    if (key === 'z') return e.shiftKey ? { type: 'redo' } : { type: 'undo' };
    if (key === 'y' && e.ctrlKey && !e.shiftKey) return { type: 'redo' };
    if (key === 'g') return e.shiftKey ? { type: 'ungroup' } : { type: 'group' };
    if (e.shiftKey) return null;
    switch (key) {
      case 'c': return { type: 'copy' };
      case 'v': return { type: 'paste' };
      case 'd': return { type: 'duplicate' };
      case 'a': return { type: 'selectAll' };
      case 'k': return { type: 'palette' };
      case 'o': return { type: 'docDrawer' };
      default: return null;
    }
  }
  if (e.key === 'Delete' || e.key === 'Backspace') return { type: 'delete' };
  if (e.key === 'Escape') return { type: 'escape' };
  // ? 即 Shift+/（美式布局），key 直接给出 '?'
  if (e.key === '?') return { type: 'help' };
  const arrow = ARROWS[e.key];
  if (arrow) {
    const k = e.shiftKey ? 10 : 1;
    return { type: 'nudge', dx: arrow.dx * k, dy: arrow.dy * k };
  }
  return null;
}

function isEditableTarget(t: EventTarget | null): boolean {
  return (
    t instanceof HTMLElement &&
    (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
  );
}

/** 全局 keydown 处理：从 store 读取最新状态，一切 model 变更走 Transaction；
 *  文档列表等宿主入口经 config 回调（无回调则对应分支 no-op） */
export function handleKeyDown(api: EditorStoreApi, e: KeyboardEvent, config: EditorConfig = {}): void {
  // Space 抓手：非输入目标才拦截（preventDefault 阻断页面滚动；重复 keydown 幂等）；
  // 输入框/contentEditable 内保留默认空格输入
  if (e.code === 'Space') {
    // 修饰键豁免：Ctrl/Cmd/Alt+Space 留给系统与浏览器（输入法切换、窗口菜单等）
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // 速查浮层打开时短路：浮层无画布交互，Space 不应进入抓手
    if (api.getState().helpOpen) return;
    if (!isEditableTarget(e.target)) {
      e.preventDefault();
      api.getState().setSpaceDown(true);
    }
    return;
  }
  if (isEditableTarget(e.target)) return;
  const cmd = resolveShortcut(e);
  if (!cmd) return;
  const store = api.getState();
  const { state } = store;
  const pageId = state.meta.currentPageId;
  const { nodeIds, edgeIds } = state.selection;

  switch (cmd.type) {
    case 'undo':
      e.preventDefault();
      store.undo();
      return;
    case 'redo':
      e.preventDefault();
      store.redo();
      return;
    case 'delete': {
      if (nodeIds.length === 0 && edgeIds.length === 0) return;
      e.preventDefault();
      // 锁定节点不可删（边不受节点锁定影响）
      const deletable = unlockedOnly(currentPage(state), nodeIds);
      if (deletable.length === 0 && edgeIds.length === 0) return;
      store.dispatch({
        steps: [
          { kind: 'deleteNodes', pageId, ids: deletable },
          { kind: 'deleteEdges', pageId, ids: edgeIds },
        ],
        label: '删除',
      });
      return;
    }
    case 'copy': {
      if (nodeIds.length === 0) return;
      e.preventDefault();
      const json = serializeSelection(state);
      writeClipboard(json);
      store.resetPasteCount();
      // 系统剪贴板为尽力而为：无权限/无 API 时静默忽略
      navigator.clipboard?.writeText(json).catch(() => {});
      return;
    }
    case 'paste': {
      const json = readClipboard();
      if (!json) return;
      e.preventDefault();
      const steps = instantiateClipboard(json, store.nextPasteOffset(), pageId);
      if (steps.length > 0) store.dispatch({ steps, label: '粘贴' });
      return;
    }
    case 'duplicate': {
      if (nodeIds.length === 0) return;
      e.preventDefault();
      const steps = instantiateClipboard(serializeSelection(state), 16, pageId);
      store.dispatch({ steps, label: '创建副本' });
      return;
    }
    case 'palette': {
      // Cmd+K 打开命令面板；preventDefault 拦截浏览器书签栏聚焦（Chrome 默认行为）
      e.preventDefault();
      // 面板/速查互斥：开面板即关速查浮层
      store.setPaletteOpen(true);
      store.setHelpOpen(false);
      return;
    }
    case 'docDrawer': {
      // Cmd+O 打开文档列表（宿主回调；库内已无抽屉状态）。
      // 仅在宿主接了回调时才 preventDefault：嵌入宿主未接时放行浏览器默认「打开文件」对话框
      if (config.onOpenDocuments) {
        e.preventDefault();
        config.onOpenDocuments();
      }
      return;
    }
    case 'help': {
      // ? 切换速查浮层；面板/速查互斥：开速查即关命令面板
      e.preventDefault();
      const next = !store.helpOpen;
      store.setHelpOpen(next);
      if (next) store.setPaletteOpen(false);
      return;
    }
    case 'selectAll': {
      e.preventDefault();
      const page = currentPage(state);
      // hidden 节点（v4）不参与全选；边不受节点 hidden 影响
      store.dispatch({
        steps: [{ kind: 'setSelection', selection: { nodeIds: page.nodeOrder.filter((id) => !page.nodes[id]?.hidden), edgeIds: [...page.edgeOrder] } }],
        addToHistory: false,
      });
      return;
    }
    case 'group': {
      // 锁定节点不可改 groupId（组合即修改）
      const groupable = unlockedOnly(currentPage(state), nodeIds);
      if (groupable.length < 2) return;
      e.preventDefault();
      const groupId = createId();
      const steps: Step[] = groupable.map((id) => ({ kind: 'updateNode', pageId, id, attrs: { groupId } }));
      store.dispatch({ steps, label: '组合' });
      return;
    }
    case 'ungroup': {
      if (nodeIds.length === 0) return;
      const page = currentPage(state);
      const grouped = unlockedOnly(page, nodeIds).filter((id) => page.nodes[id]?.groupId != null);
      if (grouped.length === 0) return;
      e.preventDefault();
      const steps: Step[] = grouped.map((id) => ({ kind: 'updateNode', pageId, id, attrs: { groupId: null } }));
      store.dispatch({ steps, label: '取消组合' });
      return;
    }
    case 'escape': {
      // ToolRail 抓手开关（spaceDown 可由点击置位）：Esc 退出；
      // 物理按住 Space 时 repeat keydown 立即重新置位，原键盘路径无行为差异
      if (store.spaceDown) store.setSpaceDown(false);
      // 速查浮层优先：第一次 Esc 只关浮层，不清选区/编辑态
      if (store.helpOpen) {
        store.setHelpOpen(false);
        return;
      }
      // 模式工具优先：第一次 Esc 只退模式（保留选区），再按一次才走常规清空。
      // cropDragging 手势中不经此分支（pointerup 回 cropping 后再 Esc），
      // 避免 transient 悬挂（beginTransient 后无 endTransient 会永久阻塞 undo）
      if (store.tool.name === 'stylePick' || store.tool.name === 'connector' || store.tool.name === 'cropping') {
        store.setTool({ name: 'idle' });
        return;
      }
      if (nodeIds.length > 0 || edgeIds.length > 0) {
        store.dispatch({
          steps: [{ kind: 'setSelection', selection: { nodeIds: [], edgeIds: [] } }],
          addToHistory: false,
        });
      }
      if (store.editingNodeId !== null || store.editingEdgeId !== null) store.setEditing(null);
      return;
    }
    case 'nudge': {
      const page = currentPage(state);
      // 锁定节点不微移
      const movable = unlockedOnly(page, nodeIds);
      if (movable.length === 0) return;
      e.preventDefault();
      const steps: Step[] = movable.map((id) => {
        const n = page.nodes[id]!;
        return { kind: 'updateNode', pageId, id, attrs: { x: n.x + cmd.dx, y: n.y + cmd.dy } };
      });
      store.beginTransient('微移');
      store.dispatch({ steps });
      store.endTransient();
      return;
    }
  }
}

/** Space 抬起即退出抓手；不检查目标，避免焦点移入输入框后状态卡死 */
export function handleKeyUp(api: EditorStoreApi, e: KeyboardEvent): void {
  if (e.code === 'Space') api.getState().setSpaceDown(false);
}

/** 全局快捷键：undo/redo、删除、复制/粘贴/副本、全选、Cmd+K 面板、Cmd+O 文档列表、? 速查、Escape、方向键微移、Space 抓手。
 *  多实例：window 监听各实例一份，经 isActiveInstance 门控只有活动实例响应
 *  （门控只加在监听闭包上——导出的 handleKeyDown/Up 保持可直测） */
export function useKeyboard(): void {
  const api = useEditorStoreApi();
  const config = useEditorConfig();
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isActiveInstance(api)) return;
      handleKeyDown(api, e, config);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!isActiveInstance(api)) return;
      handleKeyUp(api, e);
    };
    // 窗口失焦兜底复位（按住 Space 切窗会丢 keyup）
    const onBlur = () => api.getState().setSpaceDown(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [api, config]);
}
