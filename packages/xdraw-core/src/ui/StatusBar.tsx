import { Grid2x2, Grid3x3, Keyboard, Magnet, Map as MapIcon } from 'lucide-react';
import { useEditorStore } from '../editor/context';
import { IconButton } from './primitives/IconButton';
import { ZoomControls } from './ZoomControls';

/**
 * 32px 底栏（--bg-panel，App 中 PageTabs 之下）：
 * 左 = ZoomControls（栏内组件，−/%/+ 与缩放菜单，testid 全保留）；
 * 右 = minimap 开关 + 网格显示开关 + 网格吸附开关（toggle，aria-pressed 语义）+ ? 快捷键速查按钮。
 */
export function StatusBar() {
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const setSnapToGrid = useEditorStore((s) => s.setSnapToGrid);
  const gridVisible = useEditorStore((s) => s.gridVisible);
  const setGridVisible = useEditorStore((s) => s.setGridVisible);
  const guidesEnabled = useEditorStore((s) => s.guidesEnabled);
  const setGuidesEnabled = useEditorStore((s) => s.setGuidesEnabled);
  const setHelpOpen = useEditorStore((s) => s.setHelpOpen);
  const setPaletteOpen = useEditorStore((s) => s.setPaletteOpen);
  const minimapOpen = useEditorStore((s) => s.minimapOpen);
  const setMinimapOpen = useEditorStore((s) => s.setMinimapOpen);

  return (
    <div
      data-testid="status-bar"
      className="flex h-8 items-center justify-between px-3"
      style={{
        background: 'var(--bg-panel)',
        borderTop: '1px solid var(--border-default)',
        color: 'var(--text-primary)',
      }}
    >
      <ZoomControls />
      <div className="flex items-center gap-1">
        <IconButton
          icon={<MapIcon size={16} />}
          label="导航图"
          testid="minimap-toggle"
          active={minimapOpen}
          onClick={() => setMinimapOpen(!minimapOpen)}
        />
        <IconButton
          icon={<Grid2x2 size={16} />}
          label="网格显示"
          testid="grid-visible-toggle"
          active={gridVisible}
          onClick={() => setGridVisible(!gridVisible)}
        />
        <IconButton
          icon={<Grid3x3 size={16} />}
          label="网格吸附"
          testid="snap-to-grid-toggle"
          active={snapToGrid}
          onClick={() => setSnapToGrid(!snapToGrid)}
        />
        <IconButton
          icon={<Magnet size={16} />}
          label="对齐吸附"
          testid="guides-toggle"
          active={guidesEnabled}
          onClick={() => setGuidesEnabled(!guidesEnabled)}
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
