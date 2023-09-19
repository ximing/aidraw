import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '../canvas/Canvas';
import { CommandPalette } from '../ui/CommandPalette';
import { ContextMenu } from '../ui/ContextMenu';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { Minimap } from '../ui/Minimap';
import { PageTabs } from '../ui/PageTabs';
import { PropertiesPanel } from '../ui/PropertiesPanel';
import { Ruler, RULER_SIZE } from '../ui/Ruler';
import { SidePanel } from '../ui/SidePanel';
import { ShortcutHelp } from '../ui/ShortcutHelp';
import { StatusBar } from '../ui/StatusBar';
import { TextEditOverlay } from '../ui/TextEditOverlay';
import { ToolRail } from '../ui/ToolRail';
import { TopBar } from '../ui/TopBar';
import { useKeyboard } from '../hooks/useKeyboard';
import { useContextMenu } from '../hooks/useContextMenu';
import { createEditorStore } from '../store/editorStore';
import type { DiagramDoc, EditorState } from '../core/model/types';
import { EditorProvider, useEditorStoreApi, type EditorConfig } from './context';
import { createHandle, type AidrawHandle } from './handle';
import { registerInstance, updateInstanceRoot, activateInstance } from './activeInstance';

export interface AidrawEditorProps {
  /** 仅首帧消费；后续换文档走 key 重挂载或 handle.loadDoc */
  initialDoc?: DiagramDoc;
  /** doc 引用变化后触发；拖动手势期间 transient 逐帧触发属预期（宿主自行防抖） */
  onChange?: (state: EditorState, info: { label?: string }) => void;
  /** 受控主题：缺省 'light'，prop 变化即跟随 */
  theme?: 'light' | 'dark';
  onThemeChange?: (t: 'light' | 'dark') => void;
  /** mount 后触发一次，交付命令式句柄 */
  onReady?: (handle: AidrawHandle) => void;
  /** 文档列表入口（TopBar 文档名按钮 / Cmd+O）；缺省时按钮不渲染、Cmd+O no-op */
  onOpenDocuments?: () => void;
}

export function AidrawEditor(props: AidrawEditorProps) {
  const [store] = useState(() => createEditorStore(props.initialDoc));
  const [theme, setTheme] = useState<'light' | 'dark'>(props.theme ?? 'light');
  // 根 div 元素作浮层 portal 容器：首帧 null，ref 回调写 state 触发一次重渲染后可用
  const [rootEl, setRootEl] = useState<HTMLElement | null>(null);
  // props 经 ref 消费：订阅/回调闭包不因 props 变化重挂
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  });

  // 受控主题：prop 变化即跟随
  useEffect(() => {
    setTheme(props.theme ?? 'light');
  }, [props.theme]);

  // onReady 每 mount 触发一次（store 恒定 → 不重复）
  useEffect(() => {
    propsRef.current.onReady?.(createHandle(store));
  }, [store]);

  // 多实例注册：键盘/粘贴等 window 级输入只作用于活动实例（见 activeInstance.ts）
  useEffect(() => registerInstance(store), [store]);

  // 根 div 就绪后回写注册表（首帧 null → 元素；卸载回 null）
  useEffect(() => {
    updateInstanceRoot(store, rootEl);
  }, [store, rootEl]);

  // onChange：仅 doc 引用变化时触发（视口/工具态等轻量字段不触发）；
  // label 取最近历史条目标签（无历史条目时 undefined）
  useEffect(
    () =>
      store.subscribe((s, prev) => {
        if (s.state.doc === prev.state.doc) return;
        propsRef.current.onChange?.(s.state, { label: s.past[s.past.length - 1]?.label });
      }),
    [store],
  );

  const config: EditorConfig = useMemo(
    () => ({
      onOpenDocuments: props.onOpenDocuments,
      // 内部先跟随后透传：宿主不接 onThemeChange 时编辑器仍可自切换
      onThemeChange: (t) => {
        setTheme(t);
        propsRef.current.onThemeChange?.(t);
      },
    }),
    [props.onOpenDocuments],
  );

  return (
    <EditorProvider value={{ store, config, theme, portalContainer: rootEl }}>
      <EditorShell theme={theme} rootRef={setRootEl} />
    </EditorProvider>
  );
}

function EditorShell({
  theme,
  rootRef,
}: {
  theme: 'light' | 'dark';
  rootRef: (el: HTMLElement | null) => void;
}) {
  useKeyboard();
  const api = useEditorStoreApi();
  const contextMenu = useContextMenu();
  const [libraryCollapsed, setLibraryCollapsed] = useState(false);
  return (
    // xdraw-root 承载全部设计 token。操作区贴齐，区块之间只靠 1px 分割线。
    // pointerdown/focus 捕获即激活本实例（多实例输入隔离的「最后交互者」判定）
    <div
      ref={rootRef}
      className={`xdraw-root${theme === 'dark' ? ' dark' : ''} flex h-full w-full overflow-hidden`}
      style={{ background: 'var(--bg-app)' }}
      onPointerDownCapture={() => activateInstance(api)}
      onFocusCapture={() => activateInstance(api)}
    >
      <ErrorBoundary>
        <ToolRail
          libraryCollapsed={libraryCollapsed}
          onToggleLibrary={() => setLibraryCollapsed((v) => !v)}
        />
        <SidePanel collapsed={libraryCollapsed} />
        <div className="flex h-full min-w-0 flex-1 flex-col">
          {/* 顶栏、画布、底栏贴齐。底栏放在裁切区外面，缩放菜单才能向上展开 */}
          <TopBar />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex" style={{ height: RULER_SIZE }}>
              {/* 左上角块：盖住两把标尺的交汇区 */}
              <div
                data-testid="ruler-corner"
                style={{
                  width: RULER_SIZE,
                  height: RULER_SIZE,
                  background: 'var(--bg-panel)',
                  borderRight: '1px solid var(--border-default)',
                  borderBottom: '1px solid var(--border-default)',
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
                <Minimap />
              </div>
            </div>
          </div>
          <div className="flex h-12 shrink-0 items-center border-t border-line bg-panel px-3">
            <PageTabs />
            <StatusBar />
          </div>
        </div>
        <PropertiesPanel />
        <CommandPalette />
        <ShortcutHelp />
        {/* DocDrawer 已迁出库至 apps/demo（M1 起由 demo 侧渲染，经 onOpenDocuments 打开） */}
      </ErrorBoundary>
    </div>
  );
}
