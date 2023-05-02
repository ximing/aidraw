// 错误槽在库内（ErrorBoundary 也写入），此处复用保证 getErrors 单一来源
import {
  importJSON,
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
  (window as any).__AIDRAW__ = {
    getViewport: () => handle.getViewport(),
    getState: () => handle.getState(),
    getTool: () => handle.getTool(),
    getSpaceDown: () => handle.getSpaceDown(),
    dispatch: (tr: Transaction) => handle.dispatch(tr),
    undo: () => handle.undo(),
    redo: () => handle.redo(),
    getErrors: () => [...errors],
    getHistory: () => handle.getHistory(),
    clearErrors: () => { errors.length = 0; },
    exportJSON: () => handle.exportJSON(),
    renderPageSVG: () => handle.exportSVG(),
    renderPagePNG: (scale?: number) => handle.exportPNG(scale),
    importJSON: (json: string) => {
      const doc = importJSON(json);
      handle.dispatch({ steps: [{ kind: 'loadDoc', doc }], label: '导入文档' });
    },
  };
}
