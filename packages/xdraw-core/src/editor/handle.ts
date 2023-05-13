import type { DiagramDoc, EditorState } from '../core/model/types';
import type { Transaction } from '../core/state/transaction';
import { migrateDoc } from '../core/model/migrate';
import { currentPage } from '../core/state/initial';
import { exportJSON, renderPageSVG } from '../persistence/export';
import { renderPagePNG } from '../persistence/png';
import type { EditorStoreApi } from '../store/editorStore';
import type { Viewport } from '../store/viewport';
import type { ToolState } from '../store/editorStore';

/** 历史快照：past/future 为条目标签（dispatch 的 label），transient 标记手势未提交段 */
export interface HistorySnapshot {
  past: string[];
  future: string[];
  transient: boolean;
}

/** 宿主侧命令式句柄：AidrawEditor onReady 交付，全部为 store api 的薄封装 */
export interface AidrawHandle {
  getState(): EditorState;
  dispatch(tr: Transaction): void;
  undo(): void;
  redo(): void;
  /** 整文档替换：走 replaceDoc（重置历史/选区/工具态），非历史条目；含 migrateDoc 迁移（旧 schema 补默认字段） */
  loadDoc(doc: DiagramDoc): void;
  exportJSON(): string;
  exportSVG(): string;
  exportPNG(scale?: number): Promise<Blob>;
  subscribe(fn: (state: EditorState) => void): () => void;
  /** 当前视口（轻量字段，不入历史） */
  getViewport(): Viewport;
  /** 当前工具状态机状态 */
  getTool(): ToolState;
  /** Space 按住中（空格抓手；dev bridge 断言用） */
  getSpaceDown(): boolean;
  /** 历史快照（宿主自定义撤销 UI / dev bridge 断言用） */
  getHistory(): HistorySnapshot;
}

export function createHandle(api: EditorStoreApi): AidrawHandle {
  return {
    getState: () => api.getState().state,
    dispatch: (tr) => api.getState().dispatch(tr),
    undo: () => api.getState().undo(),
    redo: () => api.getState().redo(),
    loadDoc: (doc) => api.getState().replaceDoc(migrateDoc(doc)),
    exportJSON: () => exportJSON(api.getState().state.doc),
    exportSVG: () => renderPageSVG(currentPage(api.getState().state)),
    exportPNG: (scale) => renderPagePNG(currentPage(api.getState().state), scale),
    subscribe: (fn) => api.subscribe((s) => fn(s.state)),
    getViewport: () => api.getState().viewport,
    getTool: () => api.getState().tool,
    getSpaceDown: () => api.getState().spaceDown,
    getHistory: () => {
      const s = api.getState();
      return {
        past: s.past.map((e) => e.label),
        future: s.future.map((e) => e.label),
        transient: s.transient !== null,
      };
    },
  };
}
