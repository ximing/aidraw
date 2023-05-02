import { useEditorStore } from '@gmi/xdraw-core/store/editorStore';
import { currentPage } from '@gmi/xdraw-core/core/state/initial';
import { exportJSON, importJSON, renderPageSVG } from '@gmi/xdraw-core/persistence/export';
import { renderPagePNG } from '@gmi/xdraw-core/persistence/png';
// 错误槽在库内（ErrorBoundary 也写入），此处复用保证 getErrors 单一来源
import { errors, pushError } from '@gmi/xdraw-core/dev/errors';

export { errors, pushError };

export function installBridge() {
  if (!import.meta.env.DEV) return;
  window.addEventListener('error', (e) => pushError(String(e.message)));
  window.addEventListener('unhandledrejection', (e) => pushError(String(e.reason)));
  (window as any).__AIDRAW__ = {
    getViewport: () => useEditorStore.getState().viewport,
    getState: () => useEditorStore.getState().state,
    getTool: () => useEditorStore.getState().tool,
    getSpaceDown: () => useEditorStore.getState().spaceDown,
    dispatch: (tr: Parameters<ReturnType<typeof useEditorStore.getState>['dispatch']>[0]) => useEditorStore.getState().dispatch(tr),
    undo: () => useEditorStore.getState().undo(),
    redo: () => useEditorStore.getState().redo(),
    getErrors: () => [...errors],
    getHistory: () => ({
      past: useEditorStore.getState().past.map((e) => e.label),
      future: useEditorStore.getState().future.map((e) => e.label),
      transient: useEditorStore.getState().transient !== null,
    }),
    clearErrors: () => { errors.length = 0; },
    exportJSON: () => exportJSON(useEditorStore.getState().state.doc),
    renderPageSVG: () => renderPageSVG(currentPage(useEditorStore.getState().state)),
    renderPagePNG: (scale?: number) => renderPagePNG(currentPage(useEditorStore.getState().state), scale),
    importJSON: (json: string) => {
      const doc = importJSON(json);
      useEditorStore.getState().dispatch({ steps: [{ kind: 'loadDoc', doc }], label: '导入文档' });
    },
  };
}
