import { useEditorStore } from '../store/editorStore';
import { currentPage } from '../core/state/initial';
import { exportJSON, importJSON, renderPageSVG } from '../persistence/export';
import { renderPagePNG } from '../persistence/png';

export const errors: string[] = [];

export function pushError(msg: string) {
  errors.push(msg);
}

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
