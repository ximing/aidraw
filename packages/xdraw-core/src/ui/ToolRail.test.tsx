// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { ToolRail } from './ToolRail';
import { renderWithStore } from '../test/renderWithStore';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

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

// 原 resetStore(emptyState()) 的字段全部为工厂默认值，renderWithStore 新实例即等价
afterEach(cleanup);

describe('ToolRail', () => {
  it('渲染 6 个按钮：选择/连线/抓手/文本/图片/格式刷', () => {
    renderWithStore(<ToolRail />);
    expect(screen.getByTestId('rail-select')).not.toBeNull();
    expect(screen.getByTestId('rail-connector')).not.toBeNull();
    expect(screen.getByTestId('rail-hand')).not.toBeNull();
    expect(screen.getByTestId('rail-text')).not.toBeNull();
    expect(screen.getByTestId('rail-image')).not.toBeNull();
    expect(screen.getByTestId('rail-brush')).not.toBeNull();
  });

  it('语义分组：[选择/连线/抓手] | [文本/图片] | [格式刷]，组间各一条分隔线', () => {
    renderWithStore(<ToolRail />);
    const rail = screen.getByTestId('tool-rail');
    const seps = rail.querySelectorAll('[data-rail-separator]');
    expect(seps.length).toBe(2);
    // 分隔线位置：hand 之后、image 之后（ToolTip 触发 span 包裹按钮，比对按钮父节点）
    const parentOf = (testid: string) => screen.getByTestId(testid).parentElement!;
    expect(seps[0]!.previousElementSibling).toBe(parentOf('rail-hand'));
    expect(seps[0]!.nextElementSibling).toBe(parentOf('rail-text'));
    expect(seps[1]!.previousElementSibling).toBe(parentOf('rail-image'));
    expect(seps[1]!.nextElementSibling).toBe(parentOf('rail-brush'));
  });

  it('连线按钮：点击进入 connector 模式（零历史），再点/点选择退出 idle', () => {
    const { store } = renderWithStore(<ToolRail />);
    const pastLen = store.getState().past.length;
    fireEvent.click(screen.getByTestId('rail-connector'));
    expect(store.getState().tool.name).toBe('connector');
    expect(store.getState().past.length).toBe(pastLen); // 模式工具进出零历史
    fireEvent.click(screen.getByTestId('rail-connector'));
    expect(store.getState().tool.name).toBe('idle');
    fireEvent.click(screen.getByTestId('rail-connector'));
    fireEvent.click(screen.getByTestId('rail-select'));
    expect(store.getState().tool.name).toBe('idle');
  });

  it('文本按钮：点击 dispatch insertNode（text 节点插入并选中）', () => {
    const { store } = renderWithStore(<ToolRail />);
    fireEvent.click(screen.getByTestId('rail-text'));
    const s = store.getState().state;
    const page = s.doc.pages[0];
    expect(page.nodeOrder).toHaveLength(1);
    const node = page.nodes[page.nodeOrder[0]];
    expect(node.type).toBe('text');
    expect(s.selection.nodeIds).toEqual([node.id]);
  });

  it('格式刷：单选节点时点击进入 stylePick（吸取样式），再点退出 idle', () => {
    const { store } = renderWithStore(<ToolRail />);
    act(() => {
      store.setState({ state: selectedState() });
    });
    const brush = screen.getByTestId('rail-brush');
    fireEvent.click(brush);
    const tool = store.getState().tool;
    expect(tool.name).toBe('stylePick');
    fireEvent.click(brush);
    expect(store.getState().tool.name).toBe('idle');
  });

  it('格式刷：空选区时禁用', () => {
    const { store } = renderWithStore(<ToolRail />);
    const brush = screen.getByTestId('rail-brush') as HTMLButtonElement;
    expect(brush.disabled).toBe(true);
    fireEvent.click(brush);
    expect(store.getState().tool.name).toBe('idle');
  });

  it('抓手：点击切换 spaceDown；选择按钮复位 spaceDown 并回 idle', () => {
    const { store } = renderWithStore(<ToolRail />);
    fireEvent.click(screen.getByTestId('rail-hand'));
    expect(store.getState().spaceDown).toBe(true);
    fireEvent.click(screen.getByTestId('rail-hand'));
    expect(store.getState().spaceDown).toBe(false);
    // 抓手开启时点选择：退出抓手并复位工具
    fireEvent.click(screen.getByTestId('rail-hand'));
    expect(store.getState().spaceDown).toBe(true);
    fireEvent.click(screen.getByTestId('rail-select'));
    expect(store.getState().spaceDown).toBe(false);
    expect(store.getState().tool.name).toBe('idle');
  });
});
