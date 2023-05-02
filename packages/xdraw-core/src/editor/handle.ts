import type { DiagramDoc, EditorState } from '../core/model/types';
import type { Transaction } from '../core/state/transaction';
import { currentPage } from '../core/state/initial';
import { exportJSON, renderPageSVG } from '../persistence/export';
import { renderPagePNG } from '../persistence/png';
import type { EditorStoreApi } from '../store/editorStore';

/** 宿主侧命令式句柄：AidrawEditor onReady 交付，全部为 store api 的薄封装 */
export interface AidrawHandle {
  /** 内部/过渡：直接暴露 store api（demo M2 接线消费）；Task 8 收窄时决定去留 */
  readonly api: EditorStoreApi;
  getState(): EditorState;
  dispatch(tr: Transaction): void;
  undo(): void;
  redo(): void;
  /** 整文档替换：走 replaceDoc（重置历史/选区/工具态），非历史条目 */
  loadDoc(doc: DiagramDoc): void;
  exportJSON(): string;
  exportSVG(): string;
  exportPNG(): Promise<Blob>;
  subscribe(fn: (state: EditorState) => void): () => void;
}

export function createHandle(api: EditorStoreApi): AidrawHandle {
  return {
    api,
    getState: () => api.getState().state,
    dispatch: (tr) => api.getState().dispatch(tr),
    undo: () => api.getState().undo(),
    redo: () => api.getState().redo(),
    loadDoc: (doc) => api.getState().replaceDoc(doc),
    exportJSON: () => exportJSON(api.getState().state.doc),
    exportSVG: () => renderPageSVG(currentPage(api.getState().state)),
    exportPNG: () => renderPagePNG(currentPage(api.getState().state)),
    subscribe: (fn) => api.subscribe((s) => fn(s.state)),
  };
}
