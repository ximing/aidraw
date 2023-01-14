import { useEditorStore } from '../store/editorStore';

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
    getErrors: () => [...errors],
    clearErrors: () => { errors.length = 0; },
  };
}
