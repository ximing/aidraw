import { useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { importJSON } from '../persistence/export';
import { insertImageFile } from '../canvas/insertImage';
import { toggleTheme, type Theme } from './theme';
import { exportJSONFile, exportPNGFile, exportSVGFile } from './commands';
import { currentPage } from '../core/state/initial';
import { pickStyle } from '../core/model/style';
import type { Edge, ShapeNode } from '../core/model/types';

const btnClass = 'rounded-lg border border-[var(--panel-border)] bg-transparent px-2 py-1 text-xs text-[var(--text)] hover:bg-[var(--hover-bg)]';

/** 开关型按钮：active 态用 --accent 底色，否则透明 + hover */
const toggleClass = (active: boolean) =>
  `rounded-lg border px-2 py-1 text-xs ${
    active
      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]'
      : 'border-[var(--panel-border)] bg-transparent text-[var(--text)] hover:bg-[var(--hover-bg)]'
  }`;

/** 顶部工具栏：文件菜单（导入/导出）+ 撤销/重做 + 画布级开关（M5：网格吸附） */
export function TopBar() {
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const setSnapToGrid = useEditorStore((s) => s.setSnapToGrid);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const dispatch = useEditorStore((s) => s.dispatch);
  const docName = useEditorStore((s) => s.state.doc.name);
  const setDrawerOpen = useEditorStore((s) => s.setDrawerOpen);
  const tool = useEditorStore((s) => s.tool);
  const setTool = useEditorStore((s) => s.setTool);
  const selection = useEditorStore((s) => s.state.selection);
  const page = useEditorStore((s) => currentPage(s.state));
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setThemeState] = useState<Theme>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);

  // 格式刷来源：恰有单选节点或单选边时可吸取；多选/混选/空选均不可用
  const brushSource: ShapeNode | Edge | undefined =
    selection.nodeIds.length === 1 && selection.edgeIds.length === 0
      ? page.nodes[selection.nodeIds[0]]
      : selection.nodeIds.length === 0 && selection.edgeIds.length === 1
        ? page.edges[selection.edgeIds[0]]
        : undefined;
  const stylePickActive = tool.name === 'stylePick';

  const handleImportFile = async (file: File) => {
    try {
      const doc = importJSON(await file.text());
      dispatch({ steps: [{ kind: 'loadDoc', doc }], label: '导入文档' });
    } catch (err) {
      window.alert(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const menuItem = (testid: string, label: string, onClick: () => void) => (
    <button
      key={testid}
      type="button"
      data-testid={testid}
      onClick={() => {
        setMenuOpen(false);
        onClick();
      }}
      className="block w-full bg-transparent px-3 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--hover-bg)]"
    >
      {label}
    </button>
  );

  return (
    <div
      data-testid="top-bar"
      className="flex h-10 items-center gap-2 px-3"
      style={{
        background: 'var(--panel-bg)',
        borderBottom: '1px solid var(--panel-border)',
        color: 'var(--text)',
      }}
    >
      <button
        type="button"
        data-testid="doc-name-button"
        title="文档列表 (Cmd+O)"
        onClick={() => setDrawerOpen(true)}
        className={`${btnClass} max-w-40 overflow-hidden text-ellipsis whitespace-nowrap font-medium`}
      >
        {docName}
      </button>
      <div className="relative">
        <button
          type="button"
          data-testid="file-menu-button"
          aria-expanded={menuOpen}
          title="文件"
          onClick={() => setMenuOpen((v) => !v)}
          className={toggleClass(menuOpen)}
        >
          文件
        </button>
        {menuOpen && (
          <>
            {/* 透明 backdrop：点击外部关闭菜单 */}
            <div className="fixed inset-0 z-10" data-testid="file-menu-backdrop" onPointerDown={() => setMenuOpen(false)} />
            <div
              data-testid="file-menu"
              className="absolute left-0 top-full z-20 mt-1 w-36 rounded-lg py-1"
              style={{
                background: 'var(--panel-bg)',
                border: '1px solid var(--panel-border)',
                boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
              }}
            >
              {menuItem('export-json', '导出 JSON', exportJSONFile)}
              {menuItem('export-svg', '导出 SVG', exportSVGFile)}
              {menuItem('export-png', '导出 PNG', exportPNGFile)}
              {menuItem('import-json', '导入 JSON', () => fileRef.current?.click())}
              {menuItem('insert-image', '插入图片', () => imageRef.current?.click())}
            </div>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          data-testid="import-json-input"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleImportFile(file);
          }}
        />
        <input
          ref={imageRef}
          type="file"
          accept="image/*"
          data-testid="insert-image-input"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void insertImageFile(file);
          }}
        />
      </div>
      <button
        type="button"
        data-testid="undo-button"
        title="撤销 (Ctrl+Z)"
        disabled={!canUndo}
        onClick={undo}
        className={btnClass}
        style={{ opacity: canUndo ? 1 : 0.4, cursor: canUndo ? 'pointer' : 'default' }}
      >
        撤销
      </button>
      <button
        type="button"
        data-testid="redo-button"
        title="重做 (Ctrl+Shift+Z)"
        disabled={!canRedo}
        onClick={redo}
        className={btnClass}
        style={{ opacity: canRedo ? 1 : 0.4, cursor: canRedo ? 'pointer' : 'default' }}
      >
        重做
      </button>
      <button
        type="button"
        data-testid="snap-to-grid-toggle"
        aria-pressed={snapToGrid}
        title="网格吸附"
        onClick={() => setSnapToGrid(!snapToGrid)}
        className={toggleClass(snapToGrid)}
      >
        网格吸附
      </button>
      <button
        type="button"
        data-testid="format-painter"
        aria-pressed={stylePickActive}
        title="格式刷：吸取选中节点/边的样式，再点击目标应用（Alt+点击可直接吸取，Esc 取消）"
        disabled={!brushSource && !stylePickActive}
        onClick={() => {
          if (stylePickActive) setTool({ name: 'idle' });
          else if (brushSource) setTool({ name: 'stylePick', style: pickStyle(brushSource) });
        }}
        className={toggleClass(stylePickActive)}
        style={!brushSource && !stylePickActive ? { opacity: 0.4, cursor: 'default' } : undefined}
      >
        格式刷
      </button>
      <div className="min-w-0 flex-1" />
      <button
        type="button"
        data-testid="theme-toggle"
        aria-pressed={theme === 'dark'}
        title={theme === 'dark' ? '切换为浅色主题' : '切换为暗色主题'}
        onClick={() => setThemeState(toggleTheme())}
        className={toggleClass(theme === 'dark')}
      >
        {theme === 'dark' ? '暗色' : '浅色'}
      </button>
    </div>
  );
}
