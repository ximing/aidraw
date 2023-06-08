// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { TopBar } from './TopBar';
import { renderWithStore } from '../test/renderWithStore';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { DiagramDoc } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

function emptyDoc(): DiagramDoc {
  const page = createPage('P1', pid);
  return { version: DOC_VERSION, name: 'test-doc', pages: [page] };
}

// 原 resetStore 的其余字段（tool/past/future/transient）全部为工厂默认值；
// doc 经 renderWithStore 的 doc 选项注入（文档名 test-doc 断言依赖）；
// config 默认带 onOpenDocuments（文档名按钮渲染前提）
function renderTopBar(opts: { onOpenDocuments?: () => void; onThemeChange?: (t: 'light' | 'dark') => void; theme?: 'light' | 'dark' } = {}) {
  return renderWithStore(<TopBar />, {
    doc: emptyDoc(),
    config: { onOpenDocuments: opts.onOpenDocuments ?? (() => {}), onThemeChange: opts.onThemeChange },
    theme: opts.theme,
  });
}

afterEach(cleanup);

describe('TopBar', () => {
  it('36px 高（h-9），保留全部 testid', () => {
    renderTopBar();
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
    renderTopBar();
    expect(screen.queryByTestId('snap-to-grid-toggle')).toBeNull();
    expect(screen.queryByTestId('format-painter')).toBeNull();
  });

  it('文档名按钮：FileText 图标 + 文档名，点击经 config.onOpenDocuments 打开文档列表', () => {
    const onOpenDocuments = vi.fn();
    renderTopBar({ onOpenDocuments });
    const btn = screen.getByTestId('doc-name-button');
    expect(btn.textContent).toContain('test-doc');
    expect(btn.querySelector('svg.lucide-file-text')).not.toBeNull();
    fireEvent.click(btn);
    expect(onOpenDocuments).toHaveBeenCalledTimes(1);
  });

  it('无 onOpenDocuments 回调时文档名按钮不渲染', () => {
    renderWithStore(<TopBar />, { doc: emptyDoc(), config: {} });
    expect(screen.queryByTestId('doc-name-button')).toBeNull();
    // 其余锚点不受影响
    expect(screen.getByTestId('theme-toggle')).not.toBeNull();
  });

  it('撤销/重做：无历史时禁用，dispatch 后撤销可用', () => {
    const { store } = renderTopBar();
    expect((screen.getByTestId('undo-button') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('redo-button') as HTMLButtonElement).disabled).toBe(true);
    const node = createNode('rect', 0, 0, 'n1');
    act(() => {
      store.getState().dispatch({
        steps: [{ kind: 'insertNode', pageId: pid, node }],
        label: '插入',
      });
    });
    expect((screen.getByTestId('undo-button') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('undo-button'));
    expect(store.getState().state.doc.pages[0].nodeOrder).toHaveLength(0);
    expect((screen.getByTestId('redo-button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('文件菜单按钮：aria-haspopup=menu + aria-expanded 跟随开合，无 aria-pressed', () => {
    renderTopBar();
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
    renderTopBar();
    const btn = screen.getByTestId('file-menu-button');
    expect(btn.className).not.toContain('bg-[var(--accent-muted)]');
    fireEvent.click(btn);
    expect(btn.className).toContain('bg-[var(--accent-muted)]');
    expect(btn.getAttribute('aria-pressed')).toBeNull();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(btn.className).not.toContain('bg-[var(--accent-muted)]');
  });

  it('文件菜单：点击按钮展开 5 项（testid 保留），backdrop 点击关闭', () => {
    renderTopBar();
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
    renderTopBar();
    fireEvent.click(screen.getByTestId('file-menu-button'));
    fireEvent.click(screen.getByTestId('export-json'));
    expect(url.create).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('file-menu')).toBeNull();
    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('文件菜单：Esc 关闭', () => {
    renderTopBar();
    fireEvent.click(screen.getByTestId('file-menu-button'));
    expect(screen.getByTestId('file-menu')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('file-menu')).toBeNull();
  });

  it('中段页名：显示当前页名（11px --text-secondary），随 currentPageId 切换', () => {
    const { store } = renderTopBar();
    const el = screen.getByTestId('topbar-page-name');
    expect(el.textContent).toBe('P1');
    expect(el.className).toContain('text-[11px]');
    expect(el.className).toContain('truncate');
    expect(el.style.color).toBe('var(--text-secondary)');
    act(() => {
      store.getState().dispatch({
        steps: [
          { kind: 'addPage', page: createPage('第二页', 'p2') },
          { kind: 'setCurrentPage', pageId: 'p2' },
        ],
        label: '新建页面',
      });
    });
    expect(screen.getByTestId('topbar-page-name').textContent).toBe('第二页');
  });

  it('中段页名：双击进入改名，Enter 提交走 renamePage 事务', () => {
    const { store } = renderTopBar();
    fireEvent.doubleClick(screen.getByTestId('topbar-page-name'));
    const input = screen.getByTestId('topbar-page-name-input');
    fireEvent.change(input, { target: { value: '首页' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(store.getState().state.doc.pages[0].name).toBe('首页');
    expect(screen.getByTestId('topbar-page-name').textContent).toBe('首页');
    // 改名进历史，可撤销
    act(() => store.getState().undo());
    expect(store.getState().state.doc.pages[0].name).toBe('P1');
  });

  it('中段页名：Esc 取消 / 未修改不 dispatch（无空历史）', () => {
    const { store } = renderTopBar();
    // Esc 取消
    fireEvent.doubleClick(screen.getByTestId('topbar-page-name'));
    const input = screen.getByTestId('topbar-page-name-input');
    fireEvent.change(input, { target: { value: '被丢弃' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(store.getState().state.doc.pages[0].name).toBe('P1');
    expect(screen.queryByTestId('topbar-page-name-input')).toBeNull();
    // 未修改提交 → 无历史
    const before = store.getState().past.length;
    fireEvent.doubleClick(screen.getByTestId('topbar-page-name'));
    fireEvent.keyDown(screen.getByTestId('topbar-page-name-input'), { key: 'Enter' });
    expect(store.getState().past.length).toBe(before);
  });

  it('主题按钮：按 context 主题显示 Sun/Moon，点击经 config.onThemeChange 请求翻转', () => {
    const onThemeChange = vi.fn();
    renderTopBar({ onThemeChange, theme: 'light' });
    const btn = screen.getByTestId('theme-toggle');
    expect(btn.querySelector('svg.lucide-sun')).not.toBeNull();
    fireEvent.click(btn);
    expect(onThemeChange).toHaveBeenCalledWith('dark');
  });

  it('主题按钮：暗色态显示 Moon，点击请求切浅色', () => {
    const onThemeChange = vi.fn();
    renderTopBar({ onThemeChange, theme: 'dark' });
    const btn = screen.getByTestId('theme-toggle');
    expect(btn.querySelector('svg.lucide-moon')).not.toBeNull();
    fireEvent.click(btn);
    expect(onThemeChange).toHaveBeenCalledWith('light');
  });
});
