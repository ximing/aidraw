import { useEditorStore } from '../store/editorStore';

/** 顶部工具栏：撤销/重做 + 画布级开关（M5：网格吸附） */
export function TopBar() {
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const setSnapToGrid = useEditorStore((s) => s.setSnapToGrid);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  return (
    <div
      data-testid="top-bar"
      className="flex h-9 items-center gap-2 px-3"
      style={{
        background: 'var(--panel-bg)',
        borderBottom: '1px solid var(--panel-border)',
        color: 'var(--text)',
      }}
    >
      <button
        type="button"
        data-testid="undo-button"
        title="撤销 (Ctrl+Z)"
        disabled={!canUndo}
        onClick={undo}
        className="rounded px-2 py-1 text-xs"
        style={{
          background: 'transparent',
          color: 'var(--text)',
          border: '1px solid var(--panel-border)',
          opacity: canUndo ? 1 : 0.4,
          cursor: canUndo ? 'pointer' : 'default',
        }}
      >
        撤销
      </button>
      <button
        type="button"
        data-testid="redo-button"
        title="重做 (Ctrl+Shift+Z)"
        disabled={!canRedo}
        onClick={redo}
        className="rounded px-2 py-1 text-xs"
        style={{
          background: 'transparent',
          color: 'var(--text)',
          border: '1px solid var(--panel-border)',
          opacity: canRedo ? 1 : 0.4,
          cursor: canRedo ? 'pointer' : 'default',
        }}
      >
        重做
      </button>
      <button
        type="button"
        data-testid="snap-to-grid-toggle"
        aria-pressed={snapToGrid}
        title="网格吸附"
        onClick={() => setSnapToGrid(!snapToGrid)}
        className="rounded px-2 py-1 text-xs"
        style={{
          background: snapToGrid ? 'var(--accent)' : 'transparent',
          color: snapToGrid ? '#ffffff' : 'var(--text)',
          border: '1px solid var(--panel-border)',
        }}
      >
        网格吸附
      </button>
    </div>
  );
}
