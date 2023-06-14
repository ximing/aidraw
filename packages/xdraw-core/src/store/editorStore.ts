import { createStore } from 'zustand/vanilla';
import { applyPatches, type Patch } from 'immer';
import type { DiagramDoc, EditorState } from '../core/model/types';
import { migrateDoc } from '../core/model/migrate';
import { applyTransaction, type Transaction } from '../core/state/transaction';
import { createInitialState } from '../core/state/initial';
import type { Point, Viewport } from './viewport';
import type { MachineResult, ToolState } from '../interactions/machine';
import type { Guide } from '../core/geometry/guides';

export type { ToolState };

export interface HistoryEntry { patches: Patch[]; inversePatches: Patch[]; label: string }

/** 撤销/重做栈上限：追加后裁剪掉最老条目，防止长会话内存无界增长 */
export const HISTORY_LIMIT = 200;

const cap = (entries: HistoryEntry[]): HistoryEntry[] => entries.slice(-HISTORY_LIMIT);

export interface EditorStore {
  state: EditorState;
  viewport: Viewport;
  past: HistoryEntry[];
  future: HistoryEntry[];
  transient: HistoryEntry | null;
  tool: ToolState;
  editingNodeId: string | null;
  editingEdgeId: string | null;
  /** 指针在画布元素内的屏幕坐标（标尺指示线用；轻量字段，不入历史） */
  pointerScreen: Point | null;
  /** 网格吸附开关（默认开） */
  snapToGrid: boolean;
  /** 网格点阵显示开关（默认开；UI 状态，不入历史） */
  gridVisible: boolean;
  /** 对齐吸附（智能参考线）开关（默认开；UI 状态，不入历史） */
  guidesEnabled: boolean;
  /** 命令面板开关（Cmd+K；UI 状态，不入历史） */
  paletteOpen: boolean;
  /** minimap 悬浮图开关（UI 状态，不入历史） */
  minimapOpen: boolean;
  /** 快捷键速查浮层开关（?；UI 状态，不入历史） */
  helpOpen: boolean;
  /** Space 按住中（空格抓手；轻量字段，不入历史） */
  spaceDown: boolean;
  /** 当前命中的智能对齐参考线（拖动/缩放期间；轻量字段，不入历史） */
  guides: Guide[];
  /** 最近一次格式刷应用成功的时间戳（0=从未；双击抑制窗口用，不入历史） */
  lastStyleAppliedAt: number;
  /** 连续粘贴计数（粘贴偏移阶梯；轻量字段，不入历史。剪贴板 payload 是跨实例共享的
   *  模块单例，计数按实例持有——A 复制 B 连贴，B 的阶梯从 16 起） */
  pasteCount: number;
  dispatch: (tr: Transaction) => void;
  /** 整文档替换（启动恢复）：走 loadDoc 事务路径，重置 state/past/future/transient */
  replaceDoc: (doc: DiagramDoc) => void;
  beginTransient: (label: string) => void;
  endTransient: () => void;
  undo: () => void;
  redo: () => void;
  setViewport: (vp: Viewport) => void;
  setTool: (t: ToolState) => void;
  setEditing: (id: string | null) => void;
  setEditingEdge: (id: string | null) => void;
  setPointerScreen: (p: Point | null) => void;
  setSnapToGrid: (v: boolean) => void;
  setGridVisible: (v: boolean) => void;
  setGuidesEnabled: (v: boolean) => void;
  setPaletteOpen: (v: boolean) => void;
  setMinimapOpen: (v: boolean) => void;
  setHelpOpen: (v: boolean) => void;
  setSpaceDown: (v: boolean) => void;
  setGuides: (g: Guide[]) => void;
  /** 连续粘贴偏移：每次累加 16；复制时经 resetPasteCount 清零 */
  nextPasteOffset: () => number;
  resetPasteCount: () => void;
  applyMachineResult: (r: MachineResult) => void;
}

/** store 工厂：每个 EditorProvider（或测试用例）持独立实例；action 实现与旧单例逐字一致 */
export function createEditorStore(initialDoc?: DiagramDoc) {
  // initialDoc 统一过 migrateDoc（旧 schema 补默认字段）；migrateDoc 对空 pages 原样通过（map 空数组），
  // 此时回退 createInitialState() 的缺省 doc，避免 meta.currentPageId 无从指认导致 currentPage 抛错
  const seed = initialDoc ? migrateDoc(initialDoc) : undefined;
  return createStore<EditorStore>()((set, get) => ({
  // initialDoc 存在时 meta.currentPageId 必须指向其 pages[0]（否则 currentPage 抛错）
  state: seed && seed.pages.length > 0
    ? { ...createInitialState(), doc: seed, meta: { currentPageId: seed.pages[0].id } }
    : createInitialState(),
  viewport: { x: 0, y: 0, zoom: 1 },
  past: [],
  future: [],
  transient: null,
  tool: { name: 'idle' },
  editingNodeId: null,
  editingEdgeId: null,
  pointerScreen: null,
  snapToGrid: true,
  gridVisible: true,
  guidesEnabled: true,
  paletteOpen: false,
  minimapOpen: false,
  helpOpen: false,
  spaceDown: false,
  guides: [],
  lastStyleAppliedAt: 0,
  pasteCount: 0,

  dispatch: (tr) => {
    const { state, past, transient } = get();
    const r = applyTransaction(state, tr);
    if (r.patches.length === 0) return;
    if (import.meta.env.DEV) {
      console.debug('[tr]', tr.label, tr.steps.map((s) => s.kind), r.patches.length);
    }
    const record = tr.addToHistory !== false;
    if (transient) {
      set({
        state: r.state,
        transient: {
          label: transient.label,
          patches: [...transient.patches, ...r.patches],
          inversePatches: [...r.inversePatches, ...transient.inversePatches],
        },
        future: [],
      });
      return;
    }
    set({
      state: r.state,
      past: record ? cap([...past, { patches: r.patches, inversePatches: r.inversePatches, label: tr.label ?? '' }]) : past,
      future: record ? [] : get().future,
    });
  },

  replaceDoc: (doc) => {
    const r = applyTransaction(get().state, {
      label: '加载文档',
      steps: [{ kind: 'loadDoc', doc }],
      addToHistory: false,
    });
    if (r.patches.length === 0) return;
    set({ state: r.state, past: [], future: [], transient: null, tool: { name: 'idle' }, editingNodeId: null, editingEdgeId: null, guides: [] });
  },

  beginTransient: (label) => {
    const { transient, past } = get();
    // 已有未提交 transient（如跨字段直接点击）：先提交再开新段，避免静默丢历史
    if (transient && transient.patches.length > 0) {
      set({ past: cap([...past, transient]), future: [], transient: { label, patches: [], inversePatches: [] } });
    } else {
      set({ transient: { label, patches: [], inversePatches: [] } });
    }
  },

  endTransient: () => {
    const { transient, past } = get();
    if (transient && transient.patches.length > 0) set({ past: cap([...past, transient]), transient: null, future: [] });
    else set({ transient: null });
  },

  undo: () => {
    const { state, past, future, transient } = get();
    // 手势（拖动/缩放/属性编辑）未提交时禁止撤销：否则会把正在被更新的节点从历史中抹掉，
    // 后续 updateNode 落到不存在的 id 上直接抛错
    if (transient) return;
    const entry = past[past.length - 1];
    if (!entry) return;
    set({ state: applyPatches(state, entry.inversePatches), past: past.slice(0, -1), future: cap([...future, entry]) });
  },

  redo: () => {
    const { state, past, future, transient } = get();
    if (transient) return;
    const entry = future[future.length - 1];
    if (!entry) return;
    set({ state: applyPatches(state, entry.patches), past: cap([...past, entry]), future: future.slice(0, -1) });
  },

  setViewport: (vp) => set({ viewport: vp }),
  setTool: (t) => set({ tool: t }),
  // 节点/边文本编辑互斥。setEditing 是「结束编辑」的统一通道（所有 pointerdown 都经它清除），
  // 因此任何赋值都连带清边编辑；setEditingEdge(null) 只清边自身（边浮层提交后不影响其他状态）。
  setEditing: (id) => set({ editingNodeId: id, editingEdgeId: null }),
  setEditingEdge: (id) => set(id !== null ? { editingEdgeId: id, editingNodeId: null } : { editingEdgeId: null }),
  setPointerScreen: (p) => set({ pointerScreen: p }),
  setSnapToGrid: (v) => set({ snapToGrid: v }),
  setGridVisible: (v) => set({ gridVisible: v }),
  setGuidesEnabled: (v) => set({ guidesEnabled: v }),
  setPaletteOpen: (v) => set({ paletteOpen: v }),
  setMinimapOpen: (v) => set({ minimapOpen: v }),
  setHelpOpen: (v) => set({ helpOpen: v }),
  setSpaceDown: (v) => set({ spaceDown: v }),
  setGuides: (g) => set({ guides: g }),
  nextPasteOffset: () => {
    const n = get().pasteCount + 1;
    set({ pasteCount: n });
    return n * 16;
  },
  resetPasteCount: () => set({ pasteCount: 0 }),

  applyMachineResult: (r) => {
    if (r.beginTransient) get().beginTransient(r.beginTransient);
    r.transactions?.forEach((tr) => get().dispatch(tr));
    if (r.endTransient) get().endTransient();
    if (r.tool !== undefined) get().setTool(r.tool);
    if (r.setEditing !== undefined) get().setEditing(r.setEditing);
    if (r.setEditingEdge !== undefined) get().setEditingEdge(r.setEditingEdge);
    if (r.setGuides !== undefined) get().setGuides(r.setGuides);
    if (r.setViewport !== undefined) get().setViewport(r.setViewport);
    if (r.styleApplied) set({ lastStyleAppliedAt: Date.now() });
  },
  }));
}

export type EditorStoreApi = ReturnType<typeof createEditorStore>;
