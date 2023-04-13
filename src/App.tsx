import { useState } from 'react';
import { Canvas } from './canvas/Canvas';
import { CommandPalette } from './ui/CommandPalette';
import { ContextMenu } from './ui/ContextMenu';
import { DocDrawer } from './ui/DocDrawer';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { PageTabs } from './ui/PageTabs';
import { PropertiesPanel } from './ui/PropertiesPanel';
import { Ruler, RULER_SIZE } from './ui/Ruler';
import { ShapeLibrary } from './ui/ShapeLibrary';
import { ShortcutHelp } from './ui/ShortcutHelp';
import { TextEditOverlay } from './ui/TextEditOverlay';
import { ToolRail } from './ui/ToolRail';
import { TopBar } from './ui/TopBar';
import { ZoomControls } from './ui/ZoomControls';
import { useKeyboard } from './hooks/useKeyboard';
import { useContextMenu } from './hooks/useContextMenu';

function App() {
  useKeyboard();
  const contextMenu = useContextMenu();
  const [libraryCollapsed, setLibraryCollapsed] = useState(false);
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <ErrorBoundary>
        <ToolRail
          libraryCollapsed={libraryCollapsed}
          onToggleLibrary={() => setLibraryCollapsed((v) => !v)}
        />
        <ShapeLibrary collapsed={libraryCollapsed} />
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
              <Canvas onContextMenu={contextMenu.open} />
              <TextEditOverlay />
              <ContextMenu menu={contextMenu.menu} onClose={contextMenu.close} />
              <ZoomControls />
            </div>
          </div>
          <PageTabs />
        </div>
        <PropertiesPanel />
        <CommandPalette />
        <ShortcutHelp />
        <DocDrawer />
      </ErrorBoundary>
    </div>
  );
}

export default App;
