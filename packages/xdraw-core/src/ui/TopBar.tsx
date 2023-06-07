import { useRef, useState } from 'react';
import { Download, FileText, Moon, Redo2, Sun, Undo2 } from 'lucide-react';
import { useEditorConfig, useEditorStore, useEditorStoreApi, useEditorTheme } from '../editor/context';
import { importJSON } from '../persistence/export';
import { insertImageFile } from '../canvas/insertImage';
import { exportJSONFile, exportPNGFile, exportSVGFile } from './commands';
import { IconButton } from './primitives/IconButton';
import { Menu } from './primitives/Menu';
import { Tooltip } from './primitives/Tooltip';
import type { MenuItem } from './contextMenuModel';

/**
 * 顶部工具栏（36px，图标化）：
 * 左 = 文档名按钮（FileText + 名称，打开文档列表）；中 = 撤销/重做（IconButton）；
 * 右 = 主题切换（Sun/Moon 按当前态）+ 文件菜单（Download 图标，菜单体消费 Menu primitives）。
 * 网格吸附开关移交底栏（Task 8）；格式刷已在 ToolRail。
 */
export function TopBar() {
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const dispatch = useEditorStore((s) => s.dispatch);
  const docName = useEditorStore((s) => s.state.doc.name);
  const api = useEditorStoreApi();
  const { onOpenDocuments, onThemeChange } = useEditorConfig();
  const theme = useEditorTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (file: File) => {
    try {
      const doc = importJSON(await file.text());
      dispatch({ steps: [{ kind: 'loadDoc', doc }], label: '导入文档' });
    } catch (err) {
      window.alert(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const fileMenuItems: MenuItem[] = [
    { id: 'export-json', label: '导出 JSON', action: () => exportJSONFile(api) },
    { id: 'export-svg', label: '导出 SVG', action: () => exportSVGFile(api) },
    { id: 'export-png', label: '导出 PNG', action: () => exportPNGFile(api) },
    { id: 'import-json', label: '导入 JSON', action: () => fileRef.current?.click() },
    { id: 'insert-image', label: '插入图片', action: () => imageRef.current?.click() },
  ];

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
      {/* 文档名按钮 = 文档列表入口；宿主未接 onOpenDocuments 时不渲染 */}
      {onOpenDocuments && (
        <Tooltip label="文档列表 (Cmd+O)">
          <button
            type="button"
            data-testid="doc-name-button"
            onClick={onOpenDocuments}
            className="flex h-7 max-w-40 items-center gap-1.5 overflow-hidden rounded-[var(--radius-m)] px-2 text-xs font-medium whitespace-nowrap transition-colors duration-[var(--anim-fast)] outline-none hover:bg-[var(--hover-bg)] focus-visible:shadow-[0_0_0_2px_var(--focus-ring)]"
          >
            <FileText size={14} className="shrink-0" />
            <span className="overflow-hidden text-ellipsis">{docName}</span>
          </button>
        </Tooltip>
      )}
      <div className="min-w-0 flex-1" />
      <div className="flex items-center gap-1">
        <IconButton
          icon={<Undo2 size={16} />}
          label="撤销"
          title="撤销 (Ctrl+Z)"
          testid="undo-button"
          disabled={!canUndo}
          onClick={undo}
        />
        <IconButton
          icon={<Redo2 size={16} />}
          label="重做"
          title="重做 (Ctrl+Shift+Z)"
          testid="redo-button"
          disabled={!canRedo}
          onClick={redo}
        />
      </div>
      <div className="min-w-0 flex-1" />
      <IconButton
        icon={theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
        label={theme === 'dark' ? '切换为浅色主题' : '切换为暗色主题'}
        testid="theme-toggle"
        active={theme === 'dark'}
        onClick={() => onThemeChange?.(theme === 'dark' ? 'light' : 'dark')}
      />
      <div className="relative">
        <IconButton
          icon={<Download size={16} />}
          label="文件"
          testid="file-menu-button"
          haspopup="menu"
          expanded={menuOpen}
          visualActive={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        />
        {menuOpen && (
          <>
            {/* 透明 backdrop：点击外部关闭菜单 */}
            <div
              className="fixed inset-0 z-10"
              data-testid="file-menu-backdrop"
              onPointerDown={() => setMenuOpen(false)}
            />
            <div className="absolute right-0 top-full z-20 mt-1">
              <Menu
                items={fileMenuItems}
                onSelect={() => {}}
                onClose={() => setMenuOpen(false)}
                testid="file-menu"
              />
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
            if (file) void insertImageFile(api, file);
          }}
        />
      </div>
    </div>
  );
}
