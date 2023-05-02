// 错误槽在库内（ErrorBoundary 也写入），此处复用保证 getErrors 单一来源
import {
  currentPage,
  exportJSON,
  importJSON,
  renderPageSVG,
  renderPagePNG,
  errors,
  pushError,
  type EditorStoreApi,
  type Transaction,
} from '@gmi/xdraw-core';

// window 级错误监听只装一次（StrictMode 下 onReady 会触发两次 installBridge）；
// __AIDRAW__ 每次重写，getter 闭包始终指向最新 api
let listenersInstalled = false;

export function installBridge(api: EditorStoreApi) {
  if (!import.meta.env.DEV) return;
  if (!listenersInstalled) {
    listenersInstalled = true;
    window.addEventListener('error', (e) => pushError(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => pushError(String(e.reason)));
  }
  (window as any).__AIDRAW__ = {
    getViewport: () => api.getState().viewport,
    getState: () => api.getState().state,
    getTool: () => api.getState().tool,
    getSpaceDown: () => api.getState().spaceDown,
    dispatch: (tr: Transaction) => api.getState().dispatch(tr),
    undo: () => api.getState().undo(),
    redo: () => api.getState().redo(),
    getErrors: () => [...errors],
    getHistory: () => ({
      past: api.getState().past.map((e) => e.label),
      future: api.getState().future.map((e) => e.label),
      transient: api.getState().transient !== null,
    }),
    clearErrors: () => { errors.length = 0; },
    exportJSON: () => exportJSON(api.getState().state.doc),
    renderPageSVG: () => renderPageSVG(currentPage(api.getState().state)),
    renderPagePNG: (scale?: number) => renderPagePNG(currentPage(api.getState().state), scale),
    importJSON: (json: string) => {
      const doc = importJSON(json);
      api.getState().dispatch({ steps: [{ kind: 'loadDoc', doc }], label: '导入文档' });
    },
  };
}
