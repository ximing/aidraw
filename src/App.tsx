import { useEffect } from 'react';
import { Canvas } from './canvas/Canvas';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { PropertiesPanel } from './ui/PropertiesPanel';
import { Ruler, RULER_SIZE } from './ui/Ruler';
import { ShapeLibrary } from './ui/ShapeLibrary';
import { TextEditOverlay } from './ui/TextEditOverlay';
import { TopBar } from './ui/TopBar';
import { useEditorStore } from './store/editorStore';

function isEditableTarget(t: EventTarget | null): boolean {
  return (
    t instanceof HTMLElement &&
    (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
  );
}

// M4 验收需要的最小删除键支持；Task 16 将扩展为完整 useKeyboard 快捷键体系
function useDeleteKey() {
  const dispatch = useEditorStore((s) => s.dispatch);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (isEditableTarget(e.target)) return;
      const { state } = useEditorStore.getState();
      const { nodeIds, edgeIds } = state.selection;
      if (nodeIds.length === 0 && edgeIds.length === 0) return;
      e.preventDefault();
      dispatch({
        steps: [
          { kind: 'deleteNodes', pageId: state.meta.currentPageId, ids: nodeIds },
          { kind: 'deleteEdges', pageId: state.meta.currentPageId, ids: edgeIds },
        ],
        label: '删除',
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);
}

function App() {
  useDeleteKey();
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <ErrorBoundary>
        <ShapeLibrary />
        <div className="flex h-full min-w-0 flex-1 flex-col">
          <TopBar />
          <div className="flex" style={{ height: RULER_SIZE }}>
            {/* 左上角块：盖住两把标尺的交汇区 */}
            <div
              data-testid="ruler-corner"
              style={{
                width: RULER_SIZE,
                height: RULER_SIZE,
                background: 'var(--panel-bg)',
                borderRight: '1px solid var(--panel-border)',
                borderBottom: '1px solid var(--panel-border)',
                boxSizing: 'border-box',
              }}
            />
            <div className="min-w-0 flex-1">
              <Ruler axis="x" />
            </div>
          </div>
          <div className="flex min-h-0 flex-1">
            <div style={{ width: RULER_SIZE }}>
              <Ruler axis="y" />
            </div>
            <div className="relative min-w-0 flex-1">
              <Canvas />
              <TextEditOverlay />
            </div>
          </div>
        </div>
        <PropertiesPanel />
      </ErrorBoundary>
    </div>
  );
}

export default App;
