// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ToolRail } from './ToolRail';
import { useEditorStore } from '../store/editorStore';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

/** 空页状态（无选区） */
function emptyState(): EditorState {
  const page = createPage('P1', pid);
  return {
    doc: { version: DOC_VERSION, name: 'test', pages: [page] },
    selection: { nodeIds: [], edgeIds: [] },
    meta: { currentPageId: pid },
  };
}

/** 单选节点 n1 的状态（格式刷可吸取） */
function selectedState(): EditorState {
  const page = createPage('P1', pid);
  const n = createNode('rect', 100, 50, 'n1');
  page.nodes[n.id] = n;
  page.nodeOrder.push(n.id);
  return {
    doc: { version: DOC_VERSION, name: 'test', pages: [page] },
    selection: { nodeIds: ['n1'], edgeIds: [] },
    meta: { currentPageId: pid },
  };
}

function resetStore(state: EditorState): void {
  useEditorStore.setState({
    state,
    tool: { name: 'idle' },
    spaceDown: false,
    past: [],
    future: [],
    transient: null,
  });
}

afterEach(cleanup);

describe('ToolRail', () => {
  beforeEach(() => resetStore(emptyState()));

  it('渲染 5 个按钮：选择/抓手/文本/图片/格式刷', () => {
    render(<ToolRail />);
    expect(screen.getByTestId('rail-select')).not.toBeNull();
    expect(screen.getByTestId('rail-hand')).not.toBeNull();
    expect(screen.getByTestId('rail-text')).not.toBeNull();
    expect(screen.getByTestId('rail-image')).not.toBeNull();
    expect(screen.getByTestId('rail-brush')).not.toBeNull();
  });

  it('文本按钮：点击 dispatch insertNode（text 节点插入并选中）', () => {
    render(<ToolRail />);
    fireEvent.click(screen.getByTestId('rail-text'));
    const s = useEditorStore.getState().state;
    const page = s.doc.pages[0];
    expect(page.nodeOrder).toHaveLength(1);
    const node = page.nodes[page.nodeOrder[0]];
    expect(node.type).toBe('text');
    expect(s.selection.nodeIds).toEqual([node.id]);
  });

  it('格式刷：单选节点时点击进入 stylePick（吸取样式），再点退出 idle', () => {
    resetStore(selectedState());
    render(<ToolRail />);
    const brush = screen.getByTestId('rail-brush');
    fireEvent.click(brush);
    const tool = useEditorStore.getState().tool;
    expect(tool.name).toBe('stylePick');
    fireEvent.click(brush);
    expect(useEditorStore.getState().tool.name).toBe('idle');
  });

  it('格式刷：空选区时禁用', () => {
    render(<ToolRail />);
    const brush = screen.getByTestId('rail-brush') as HTMLButtonElement;
    expect(brush.disabled).toBe(true);
    fireEvent.click(brush);
    expect(useEditorStore.getState().tool.name).toBe('idle');
  });

  it('抓手：点击切换 spaceDown；选择按钮复位 spaceDown 并回 idle', () => {
    render(<ToolRail />);
    fireEvent.click(screen.getByTestId('rail-hand'));
    expect(useEditorStore.getState().spaceDown).toBe(true);
    fireEvent.click(screen.getByTestId('rail-hand'));
    expect(useEditorStore.getState().spaceDown).toBe(false);
    // 抓手开启时点选择：退出抓手并复位工具
    fireEvent.click(screen.getByTestId('rail-hand'));
    expect(useEditorStore.getState().spaceDown).toBe(true);
    fireEvent.click(screen.getByTestId('rail-select'));
    expect(useEditorStore.getState().spaceDown).toBe(false);
    expect(useEditorStore.getState().tool.name).toBe('idle');
  });
});
