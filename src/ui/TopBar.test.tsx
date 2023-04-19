// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { TopBar } from './TopBar';
import { useEditorStore } from '../store/editorStore';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

function emptyState(): EditorState {
  const page = createPage('P1', pid);
  return {
    doc: { version: DOC_VERSION, name: 'test-doc', pages: [page] },
    selection: { nodeIds: [], edgeIds: [] },
    meta: { currentPageId: pid },
  };
}

function resetStore(state: EditorState = emptyState()): void {
  useEditorStore.setState({
    state,
    tool: { name: 'idle' },
    past: [],
    future: [],
    transient: null,
    drawerOpen: false,
  });
}

afterEach(cleanup);

describe('TopBar', () => {
  beforeEach(() => resetStore());

  it('36px 高（h-9），保留全部 testid', () => {
    render(<TopBar />);
    const bar = screen.getByTestId('top-bar');
    expect(bar.className).toContain('h-9');
    expect(bar.className).not.toContain('h-10');
    expect(screen.getByTestId('doc-name-button')).not.toBeNull();
    expect(screen.getByTestId('undo-button')).not.toBeNull();
    expect(screen.getByTestId('redo-button')).not.toBeNull();
    expect(screen.getByTestId('theme-toggle')).not.toBeNull();
    expect(screen.getByTestId('file-menu-button')).not.toBeNull();
    expect(screen.getByTestId('import-json-input')).not.toBeNull();
    expect(screen.getByTestId('insert-image-input')).not.toBeNull();
  });

  it('网格吸附/格式刷按钮已移出 TopBar', () => {
    render(<TopBar />);
    expect(screen.queryByTestId('snap-to-grid-toggle')).toBeNull();
    expect(screen.queryByTestId('format-painter')).toBeNull();
  });

  it('文档名按钮：FileText 图标 + 文档名，点击打开文档列表', () => {
    render(<TopBar />);
    const btn = screen.getByTestId('doc-name-button');
    expect(btn.textContent).toContain('test-doc');
    expect(btn.querySelector('svg.lucide-file-text')).not.toBeNull();
    fireEvent.click(btn);
    expect(useEditorStore.getState().drawerOpen).toBe(true);
  });

  it('撤销/重做：无历史时禁用，dispatch 后撤销可用', () => {
    render(<TopBar />);
    expect((screen.getByTestId('undo-button') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('redo-button') as HTMLButtonElement).disabled).toBe(true);
    const node = createNode('rect', 0, 0, 'n1');
    act(() => {
      useEditorStore.getState().dispatch({
        steps: [{ kind: 'insertNode', pageId: pid, node }],
        label: '插入',
      });
    });
    expect((screen.getByTestId('undo-button') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('undo-button'));
    expect(useEditorStore.getState().state.doc.pages[0].nodeOrder).toHaveLength(0);
    expect((screen.getByTestId('redo-button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('文件菜单按钮：aria-haspopup=menu + aria-expanded 跟随开合，无 aria-pressed', () => {
    render(<TopBar />);
    const btn = screen.getByTestId('file-menu-button');
    expect(btn.getAttribute('aria-haspopup')).toBe('menu');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-pressed')).toBeNull();
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('文件菜单按钮：打开态有 active 高亮样式（visualActive），仍无 aria-pressed', () => {
    render(<TopBar />);
    const btn = screen.getByTestId('file-menu-button');
    expect(btn.className).not.toContain('bg-[var(--sidebar-active)]');
    fireEvent.click(btn);
    expect(btn.className).toContain('bg-[var(--sidebar-active)]');
    expect(btn.getAttribute('aria-pressed')).toBeNull();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(btn.className).not.toContain('bg-[var(--sidebar-active)]');
  });

  it('文件菜单：点击按钮展开 5 项（testid 保留），backdrop 点击关闭', () => {
    render(<TopBar />);
    expect(screen.queryByTestId('file-menu')).toBeNull();
    fireEvent.click(screen.getByTestId('file-menu-button'));
    expect(screen.getByTestId('file-menu')).not.toBeNull();
    expect(screen.getByTestId('export-json')).not.toBeNull();
    expect(screen.getByTestId('export-svg')).not.toBeNull();
    expect(screen.getByTestId('export-png')).not.toBeNull();
    expect(screen.getByTestId('import-json')).not.toBeNull();
    expect(screen.getByTestId('insert-image')).not.toBeNull();
    fireEvent.pointerDown(screen.getByTestId('file-menu-backdrop'));
    expect(screen.queryByTestId('file-menu')).toBeNull();
  });

  it('文件菜单：点击导出 JSON 触发导出并关闭菜单', () => {
    const url = { create: vi.fn(() => 'blob:mock'), revoke: vi.fn() };
    vi.stubGlobal('URL', { ...URL, createObjectURL: url.create, revokeObjectURL: url.revoke });
    // happy-dom 不实现 <a download> 导航，拦截 click 保持 console 干净
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    render(<TopBar />);
    fireEvent.click(screen.getByTestId('file-menu-button'));
    fireEvent.click(screen.getByTestId('export-json'));
    expect(url.create).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('file-menu')).toBeNull();
    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('文件菜单：Esc 关闭', () => {
    render(<TopBar />);
    fireEvent.click(screen.getByTestId('file-menu-button'));
    expect(screen.getByTestId('file-menu')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('file-menu')).toBeNull();
  });

  it('主题按钮：按当前态显示 Sun/Moon，点击切换 <html> .dark', () => {
    document.documentElement.classList.remove('dark');
    render(<TopBar />);
    const btn = screen.getByTestId('theme-toggle');
    expect(btn.querySelector('svg.lucide-sun')).not.toBeNull();
    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(btn.querySelector('svg.lucide-moon')).not.toBeNull();
    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
