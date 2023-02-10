import { useEditorStore } from '../store/editorStore';

/** 顶部工具栏：画布级开关（M5：网格吸附） */
export function TopBar() {
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const setSnapToGrid = useEditorStore((s) => s.setSnapToGrid);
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
