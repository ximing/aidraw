// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { CommandPalette } from './CommandPalette';
import { useEditorStore } from '../store/editorStore';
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

function openPalette() {
  useEditorStore.setState({ paletteOpen: true });
  render(<CommandPalette />);
}

beforeEach(() => {
  useEditorStore.setState({
    state: seedState(),
    past: [],
    future: [],
    transient: null,
    paletteOpen: false,
  });
});

afterEach(cleanup);

describe('CommandPalette', () => {
  it('打开后渲染 testid 全家桶；首项 active，项视觉与 Menu 对齐（h-7 + --hover-bg）', () => {
    openPalette();
    expect(screen.getByTestId('command-palette-backdrop')).not.toBeNull();
    expect(screen.getByTestId('command-palette')).not.toBeNull();
    expect(screen.getByTestId('command-palette-input')).not.toBeNull();
    const list = screen.getByTestId('command-palette-list');
    const active = list.querySelector('[data-active="true"]')!;
    expect(active).not.toBeNull();
    expect(active.className).toContain('h-7');
    expect(active.className).toContain('bg-[var(--hover-bg)]');
  });

  it('真实指针序列（pointerdown→click）点命令：执行且面板关闭', () => {
    openPalette();
    const item = screen.getByTestId('command-palette-list').querySelector('[data-command-id="select-all"]')!;
    fireEvent.pointerDown(item);
    fireEvent.click(item);
    expect(useEditorStore.getState().state.selection.nodeIds).toEqual(['n1']);
    expect(useEditorStore.getState().paletteOpen).toBe(false);
  });

  it('搜索行为零改动：输入过滤后 Enter 执行首个匹配', () => {
    openPalette();
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: '全选' } });
    const list = screen.getByTestId('command-palette-list');
    expect(list.querySelector('[data-command-id="select-all"]')).not.toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(useEditorStore.getState().state.selection.nodeIds).toEqual(['n1']);
    expect(useEditorStore.getState().paletteOpen).toBe(false);
  });

  it('Esc 关闭面板', () => {
    openPalette();
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Escape' });
    expect(useEditorStore.getState().paletteOpen).toBe(false);
  });

  it('backdrop pointerdown 关闭面板', () => {
    openPalette();
    fireEvent.pointerDown(screen.getByTestId('command-palette-backdrop'));
    expect(useEditorStore.getState().paletteOpen).toBe(false);
  });
});
