import { Grid3x3, Keyboard } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { IconButton } from './primitives/IconButton';
import { ZoomControls } from './ZoomControls';

/**
 * 32px 底栏（--panel-bg，App 中 PageTabs 之下）：
 * 左 = ZoomControls（栏内组件，−/%/+ 与缩放菜单，testid 全保留）；
 * 右 = 网格吸附开关（toggle，aria-pressed 语义）+ ? 快捷键速查按钮（打开 ShortcutHelp）。
 */
export function StatusBar() {
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const setSnapToGrid = useEditorStore((s) => s.setSnapToGrid);
  const setHelpOpen = useEditorStore((s) => s.setHelpOpen);
  const setPaletteOpen = useEditorStore((s) => s.setPaletteOpen);

  return (
    <div
      data-testid="status-bar"
      className="flex h-8 items-center justify-between px-3"
      style={{
        background: 'var(--panel-bg)',
        borderTop: '1px solid var(--panel-border)',
        color: 'var(--text)',
      }}
    >
      <ZoomControls />
      <div className="flex items-center gap-1">
        <IconButton
          icon={<Grid3x3 size={16} />}
          label="网格吸附"
          testid="snap-to-grid-toggle"
          active={snapToGrid}
          onClick={() => setSnapToGrid(!snapToGrid)}
        />
        <IconButton
          icon={<Keyboard size={16} />}
          label="快捷键速查"
          title="快捷键速查 (?)"
          testid="shortcut-help-button"
          onClick={() => {
            setPaletteOpen(false);
            setHelpOpen(true);
          }}
        />
      </div>
    </div>
  );
}
