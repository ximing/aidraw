import { useEffect, useState } from 'react';
import { Canvas } from './canvas/Canvas';
import { CommandPalette } from './ui/CommandPalette';
import { ContextMenu } from './ui/ContextMenu';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { PageTabs } from './ui/PageTabs';
import { PropertiesPanel } from './ui/PropertiesPanel';
import { Ruler, RULER_SIZE } from './ui/Ruler';
import { ShapeLibrary } from './ui/ShapeLibrary';
import { ShortcutHelp } from './ui/ShortcutHelp';
import { StatusBar } from './ui/StatusBar';
import { TextEditOverlay } from './ui/TextEditOverlay';
import { ToolRail } from './ui/ToolRail';
import { TopBar } from './ui/TopBar';
import { useKeyboard } from './hooks/useKeyboard';
import { useContextMenu } from './hooks/useContextMenu';
import { createEditorStore, type EditorStoreApi } from './store/editorStore';
import { EditorProvider } from './editor/context';

export interface AppProps {
  /** M2 过渡：store 实例就绪回调（demo 经它接 autosave/bridge/DocDrawer；M3 换受控 props） */
  onReady?: (api: EditorStoreApi) => void;
}

function App({ onReady }: AppProps) {
  const [store] = useState(() => createEditorStore());
  // config/theme 待 M3 Task 6 接线；theme 暂取挂载时文档主题（非响应式，当前无消费者）
  const [theme] = useState<'light' | 'dark'>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );
  // mount 后回调一次：调用方经此拿到本实例 api
  useEffect(() => {
    onReady?.(store);
  }, [onReady, store]);
  return (
    <EditorProvider value={{ store, config: {}, theme, portalContainer: null }}>
      <AppShell />
    </EditorProvider>
  );
}

function AppShell() {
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
            </div>
          </div>
          <PageTabs />
          <StatusBar />
        </div>
        <PropertiesPanel />
        <CommandPalette />
        <ShortcutHelp />
        {/* DocDrawer 已迁出库至 apps/demo（M1 起由 demo 侧 main.tsx 渲染） */}
      </ErrorBoundary>
    </div>
  );
}

export default App;
