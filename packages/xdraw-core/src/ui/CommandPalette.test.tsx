// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { CommandPalette } from './CommandPalette';
import type { EditorStoreApi } from '../store/editorStore';
import { renderWithStore } from '../test/renderWithStore';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

function seedState(): EditorState {
  const page = createPage('P1', pid);
  const n = createNode('rect', 100, 50, 'n1');
  page.nodes[n.id] = n;
  page.nodeOrder.push(n.id);
  return {
    doc: { version: DOC_VERSION, name: 'test', pages: [page] },
    selection: { nodeIds: [], edgeIds: [] },
    meta: { currentPageId: pid },
  };
}

// 渲染后注入种子态并打开面板（替代原 beforeEach 单例预置；断言语义不变）
function openPalette(): { store: EditorStoreApi } {
  const { store } = renderWithStore(<CommandPalette />);
  act(() => {
    store.setState({ state: seedState(), past: [], future: [], transient: null, paletteOpen: true });
  });
  return { store };
}

afterEach(cleanup);

describe('CommandPalette', () => {
  it('打开后渲染 testid 全家桶；首项 active（--accent-muted + --accent 文字），遮罩压暗', () => {
    openPalette();
    const backdrop = screen.getByTestId('command-palette-backdrop');
    expect(backdrop).not.toBeNull();
    expect(backdrop.style.background).toBe('var(--backdrop)');
    expect(screen.getByTestId('command-palette')).not.toBeNull();
    expect(screen.getByTestId('command-palette-input')).not.toBeNull();
    const list = screen.getByTestId('command-palette-list');
    const active = list.querySelector('[data-active="true"]')!;
    expect(active).not.toBeNull();
    expect(active.className).toContain('h-7');
    expect(active.className).toContain('bg-[var(--accent-muted)]');
    expect(active.className).toContain('text-[var(--accent)]');
  });

  it('真实指针序列（pointerdown→click）点命令：执行且面板关闭', () => {
    const { store } = openPalette();
    const item = screen.getByTestId('command-palette-list').querySelector('[data-command-id="select-all"]')!;
    fireEvent.pointerDown(item);
    fireEvent.click(item);
    expect(store.getState().state.selection.nodeIds).toEqual(['n1']);
    expect(store.getState().paletteOpen).toBe(false);
  });

  it('搜索行为零改动：输入过滤后 Enter 执行首个匹配', () => {
    const { store } = openPalette();
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '全选' } });
    const list = screen.getByTestId('command-palette-list');
    expect(list.querySelector('[data-command-id="select-all"]')).not.toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(store.getState().state.selection.nodeIds).toEqual(['n1']);
    expect(store.getState().paletteOpen).toBe(false);
  });

  it('Esc 关闭面板', () => {
    const { store } = openPalette();
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Escape' });
    expect(store.getState().paletteOpen).toBe(false);
  });

  it('页脚提示条：↑↓ 选择 · ↵ 执行 · esc 关闭（11px --text-secondary + 顶部分隔线）', () => {
    openPalette();
    const footer = screen.getByTestId('command-palette-footer');
    expect(footer.textContent).toBe('↑↓ 选择 · ↵ 执行 · esc 关闭');
    expect(footer.className).toContain('text-[11px]');
    expect(footer.className).toContain('border-t');
    expect(footer.className).toContain('border-[var(--panel-border)]');
    expect(footer.className).toContain('px-3');
    expect(footer.style.color).toBe('var(--text-secondary)');
  });

  it('backdrop pointerdown 关闭面板', () => {
    const { store } = openPalette();
    fireEvent.pointerDown(screen.getByTestId('command-palette-backdrop'));
    expect(store.getState().paletteOpen).toBe(false);
  });
});
