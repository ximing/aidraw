// 错误槽在库内（ErrorBoundary 也写入），此处复用保证 getErrors 单一来源
import {
  currentPage,
  importJSON,
  renderPagePNG,
  errors,
  pushError,
  type AidrawHandle,
  type Transaction,
} from '@gmi/xdraw-core';

// window 级错误监听只装一次（StrictMode 下 onReady 会触发两次 installBridge）；
// __AIDRAW__ 每次重写，闭包始终指向最新 handle（key 重挂载后旧 handle 随之失效）
let listenersInstalled = false;

export function installBridge(handle: AidrawHandle) {
  if (!import.meta.env.DEV) return;
  if (!listenersInstalled) {
    listenersInstalled = true;
    window.addEventListener('error', (e) => pushError(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => pushError(String(e.reason)));
  }
  // handle.api 是过渡字段（Task 8 收窄时决定去留）：viewport/tool/history 等
  // 未上 AidrawHandle 的读取暂经它直取 store
  const api = handle.api;
  (window as any).__AIDRAW__ = {
    getViewport: () => api.getState().viewport,
    getState: () => handle.getState(),
    getTool: () => api.getState().tool,
    getSpaceDown: () => api.getState().spaceDown,
    dispatch: (tr: Transaction) => handle.dispatch(tr),
    undo: () => handle.undo(),
    redo: () => handle.redo(),
    getErrors: () => [...errors],
    getHistory: () => ({
      past: api.getState().past.map((e) => e.label),
      future: api.getState().future.map((e) => e.label),
      transient: api.getState().transient !== null,
    }),
    clearErrors: () => { errors.length = 0; },
    exportJSON: () => handle.exportJSON(),
    renderPageSVG: () => handle.exportSVG(),
    renderPagePNG: (scale?: number) => renderPagePNG(currentPage(handle.getState()), scale),
    importJSON: (json: string) => {
      const doc = importJSON(json);
      handle.dispatch({ steps: [{ kind: 'loadDoc', doc }], label: '导入文档' });
    },
  };
}
