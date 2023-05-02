import { useEffect, useRef, useState } from 'react';
import { App as Editor, ErrorBoundary, type EditorStoreApi } from '@gmi/xdraw-core';
import { installBridge } from './dev/bridge';
import { loadDocument, startAutosave } from './persistence/autosave';
// DocDrawer 渲染在库 EditorProvider 之外（M1 起作为 App 兄弟节点），经 api prop 订阅同一 store
import { DocDrawer } from './ui/DocDrawer';

/**
 * demo 壳（M2 过渡形态，M3 改受控）：
 * - onReady 拿到库内编辑器 store 的 api（子组件 effect 先于本组件 effect 执行，此处必有值）
 * - 保持原 main.tsx 顺序：先 loadDocument 恢复文档，再 startAutosave 并显示画布
 * - 恢复完成前 visibility:hidden（等价原「先 load 再 render」，无空画布闪烁）
 */
export function App() {
  const apiRef = useRef<EditorStoreApi | null>(null);
  const [api, setApi] = useState<EditorStoreApi | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const a = apiRef.current;
    if (!a) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    void loadDocument(a).finally(() => {
      if (cancelled) return;
      stop = startAutosave(a);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return (
    <div style={loaded ? undefined : { visibility: 'hidden' }}>
      <Editor
        onReady={(a) => {
          apiRef.current = a;
          installBridge(a);
          setApi(a);
        }}
      />
      {/* 原库内 App.tsx 中 DocDrawer 位于 ErrorBoundary 内；迁出后单独包一层保持崩溃横幅兜底 */}
      {api && (
        <ErrorBoundary>
          <DocDrawer api={api} />
        </ErrorBoundary>
      )}
    </div>
  );
}
