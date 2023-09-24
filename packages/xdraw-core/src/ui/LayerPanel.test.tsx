// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { LayerPanel } from './LayerPanel';
import { renderWithStore } from '../test/renderWithStore';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { DiagramDoc, ShapeNode } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

/** 三节点文档：nodeOrder [a,b,c]（底→顶），展示序列应为 [c,b,a]（顶→底） */
function threeNodeDoc(mutate?: (nodes: Record<string, ShapeNode>) => void): DiagramDoc {
  const page = createPage('P1', 'p1');
  const a = createNode('rect', 0, 0, 'a');
  const b = createNode('ellipse', 0, 0, 'b');
  const c = { ...createNode('text', 0, 0, 'c'), text: '标题' };
  mutate?.({ a, b, c });
  page.nodes = { a, b, c };
  page.nodeOrder = ['a', 'b', 'c'];
  return { version: DOC_VERSION, name: 't', pages: [page] };
}

const nodeOrder = (store: ReturnType<typeof renderWithStore>['store']) =>
  store.getState().state.doc.pages[0].nodeOrder;
const nodeOf = (store: ReturnType<typeof renderWithStore>['store'], id: string) =>
  store.getState().state.doc.pages[0].nodes[id];
const selectedIds = (store: ReturnType<typeof renderWithStore>['store']) =>
  store.getState().state.selection.nodeIds;

/** DOM 中的行顺序（展示序列） */
const domRowIds = () =>
  [...document.querySelectorAll('[data-testid^="layer-row-"]')].map((el) =>
    (el as HTMLElement).dataset.layerId,
  );

describe('LayerPanel 渲染', () => {
  it('按 nodeOrder 反转（顶→底）渲染：类型图标 + 显示名', () => {
    renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    expect(domRowIds()).toEqual(['c', 'b', 'a']);
    // 自动名：text 节点取文本，其余取注册表 label
    expect(screen.getByTestId('layer-row-c').textContent).toContain('标题');
    expect(screen.getByTestId('layer-row-b').textContent).toContain('椭圆');
    expect(screen.getByTestId('layer-row-a').textContent).toContain('矩形');
    // 行高 28px
    expect(screen.getByTestId('layer-row-a').className).toContain('h-7');
  });

  it('用户重命名优先于自动名', () => {
    renderWithStore(<LayerPanel />, {
      doc: threeNodeDoc((n) => {
        n.a.name = '底板';
      }),
    });
    expect(screen.getByTestId('layer-row-a').textContent).toContain('底板');
  });

  it('空页显示「无图层」', () => {
    renderWithStore(<LayerPanel />);
    expect(screen.getByTestId('layer-empty').textContent).toContain('无图层');
  });

  it('hidden 行视觉弱化：opacity-50 + 眼睛按钮常显（aria-label 显示）', () => {
    renderWithStore(<LayerPanel />, {
      doc: threeNodeDoc((n) => {
        n.b.hidden = true;
      }),
    });
    const row = screen.getByTestId('layer-row-b');
    expect(row.className).toContain('opacity-50');
    const eye = screen.getByTestId('layer-eye-b');
    expect(eye.getAttribute('aria-label')).toBe('显示');
    expect(eye.className).not.toContain('invisible');
    // 未隐藏行：眼睛按钮 hover 才显
    expect(screen.getByTestId('layer-eye-a').className).toContain('invisible');
  });

  it('locked 行：锁定按钮常显（aria-label 解锁）', () => {
    renderWithStore(<LayerPanel />, {
      doc: threeNodeDoc((n) => {
        n.a.locked = true;
      }),
    });
    const lock = screen.getByTestId('layer-lock-a');
    expect(lock.getAttribute('aria-label')).toBe('解锁');
    expect(lock.className).not.toContain('invisible');
    expect(screen.getByTestId('layer-lock-b').className).toContain('invisible');
  });
});

describe('LayerPanel 选中', () => {
  it('点选：selection.nodeIds = 该节点，行高亮 aria-selected；不进历史', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    fireEvent.click(screen.getByTestId('layer-row-b'));
    expect(selectedIds(store)).toEqual(['b']);
    expect(screen.getByTestId('layer-row-b').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('layer-row-a').getAttribute('aria-selected')).toBe('false');
    expect(store.getState().past).toHaveLength(0); // selectionTr addToHistory:false
  });

  it('shift 多选 toggle：累加再点移除；与画布同语义', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    fireEvent.click(screen.getByTestId('layer-row-a'));
    fireEvent.click(screen.getByTestId('layer-row-c'), { shiftKey: true });
    expect(selectedIds(store)).toEqual(['a', 'c']);
    fireEvent.click(screen.getByTestId('layer-row-c'), { shiftKey: true });
    expect(selectedIds(store)).toEqual(['a']);
  });

  it('组成员扩展：点选一个成员选中整组', () => {
    const { store } = renderWithStore(<LayerPanel />, {
      doc: threeNodeDoc((n) => {
        n.a.groupId = 'g1';
        n.b.groupId = 'g1';
      }),
    });
    fireEvent.click(screen.getByTestId('layer-row-a'));
    expect(selectedIds(store)).toEqual(['a', 'b']);
  });
});

describe('LayerPanel 眼睛/锁定 toggle', () => {
  it('眼睛 toggle：hidden 置 true 且 undo 恢复；不触发选中', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    fireEvent.click(screen.getByTestId('layer-eye-b'));
    expect(nodeOf(store, 'b').hidden).toBe(true);
    expect(store.getState().past[store.getState().past.length - 1]?.label).toBe('隐藏');
    expect(selectedIds(store)).toEqual([]); // stopPropagation 生效
    act(() => store.getState().undo());
    expect(nodeOf(store, 'b').hidden).toBe(false);
  });

  it('锁定 toggle：locked 置 true 且 undo 恢复', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    fireEvent.click(screen.getByTestId('layer-lock-a'));
    expect(nodeOf(store, 'a').locked).toBe(true);
    expect(store.getState().past[store.getState().past.length - 1]?.label).toBe('锁定');
    act(() => store.getState().undo());
    expect(nodeOf(store, 'a').locked).toBe(false);
  });
});

describe('LayerPanel 重命名', () => {
  it('双击进入重命名，Enter 提交写入 node.name（单条历史）', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    fireEvent.doubleClick(screen.getByTestId('layer-row-c'));
    const input = screen.getByTestId('layer-rename-input');
    fireEvent.change(input, { target: { value: '主标题' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(nodeOf(store, 'c').name).toBe('主标题');
    expect(screen.queryByTestId('layer-rename-input')).toBeNull();
    expect(screen.getByTestId('layer-row-c').textContent).toContain('主标题');
    expect(store.getState().past).toHaveLength(1);
  });

  it('Esc 取消：不写 name、无历史', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    fireEvent.doubleClick(screen.getByTestId('layer-row-c'));
    const input = screen.getByTestId('layer-rename-input');
    fireEvent.change(input, { target: { value: '改动' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(nodeOf(store, 'c').name).toBeUndefined();
    expect(screen.queryByTestId('layer-rename-input')).toBeNull();
    expect(store.getState().past).toHaveLength(0);
  });

  it('空名 / 未修改不 dispatch（避免空历史）', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    // 空名
    fireEvent.doubleClick(screen.getByTestId('layer-row-c'));
    let input = screen.getByTestId('layer-rename-input');
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(nodeOf(store, 'c').name).toBeUndefined();
    expect(store.getState().past).toHaveLength(0);
    // 未修改（初值 = 显示名，直接 Enter）
    fireEvent.doubleClick(screen.getByTestId('layer-row-c'));
    input = screen.getByTestId('layer-rename-input');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(nodeOf(store, 'c').name).toBeUndefined();
    expect(store.getState().past).toHaveLength(0);
  });
});

describe('LayerPanel 拖拽调层', () => {
  it('向下拖过相邻行中线：让位动画，松手走 moveNodes，undo 恢复', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    const rowC = screen.getByTestId('layer-row-c'); // 展示序列 [c,b,a]，c 在 index 0
    fireEvent.pointerDown(rowC, { button: 0, clientY: 14, pointerId: 1 });
    fireEvent.pointerMove(window, { clientY: 54, pointerId: 1 }); // dy=40，越过 b 中线（42）
    // 拖拽中：被拖行跟随 + 半透明，b 上移让位 28px
    expect(rowC.dataset.dragging).toBe('true');
    expect(rowC.style.transform).toBe('translateY(40px)');
    expect(rowC.style.opacity).toBe('0.6');
    expect(screen.getByTestId('layer-row-b').style.transform).toBe('translateY(-28px)');
    expect(screen.getByTestId('layer-row-a').style.transform).toBe('');
    fireEvent.pointerUp(window, { clientY: 54, pointerId: 1 });
    // nodeOrder [a,b,c] → 移除 c 后插入位 1 → [a,c,b]
    expect(nodeOrder(store)).toEqual(['a', 'c', 'b']);
    expect(domRowIds()).toEqual(['b', 'c', 'a']);
    act(() => store.getState().undo());
    expect(nodeOrder(store)).toEqual(['a', 'b', 'c']);
    act(() => store.getState().redo());
    expect(nodeOrder(store)).toEqual(['a', 'c', 'b']);
  });

  it('拖到底部：插入位 = 展示序列末尾', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    const rowC = screen.getByTestId('layer-row-c');
    fireEvent.pointerDown(rowC, { button: 0, clientY: 14, pointerId: 1 });
    fireEvent.pointerMove(window, { clientY: 200, pointerId: 1 }); // dy=186，越过所有行
    fireEvent.pointerUp(window, { clientY: 200, pointerId: 1 });
    expect(nodeOrder(store)).toEqual(['c', 'a', 'b']); // c 沉底
  });

  it('位移未超阈值（<4px）：不进入拖拽，点击选中行为不变', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    const rowB = screen.getByTestId('layer-row-b');
    fireEvent.pointerDown(rowB, { button: 0, clientY: 42, pointerId: 1 });
    fireEvent.pointerMove(window, { clientY: 45, pointerId: 1 });
    fireEvent.pointerUp(window, { clientY: 45, pointerId: 1 });
    fireEvent.click(rowB);
    expect(nodeOrder(store)).toEqual(['a', 'b', 'c']); // 顺序未变
    expect(selectedIds(store)).toEqual(['b']); // 正常选中
    expect(store.getState().past).toHaveLength(0); // 无空拖拽事务
  });

  it('拖拽落位吞掉随后的 click：不触发选中变更', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    const rowC = screen.getByTestId('layer-row-c');
    fireEvent.pointerDown(rowC, { button: 0, clientY: 14, pointerId: 1 });
    fireEvent.pointerMove(window, { clientY: 54, pointerId: 1 });
    fireEvent.pointerUp(window, { clientY: 54, pointerId: 1 });
    fireEvent.click(rowC); // pointerup 后浏览器照例派发 click
    expect(selectedIds(store)).toEqual([]); // 未选中（click 被吞）
  });

  it('pointercancel 取消拖拽：不落位、无历史', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    fireEvent.pointerDown(screen.getByTestId('layer-row-c'), { button: 0, clientY: 14, pointerId: 1 });
    fireEvent.pointerMove(window, { clientY: 54, pointerId: 1 });
    fireEvent.pointerCancel(window, { pointerId: 1 });
    expect(nodeOrder(store)).toEqual(['a', 'b', 'c']);
    expect(store.getState().past).toHaveLength(0);
  });

  it('行尾按钮区域 pointerdown 不启动拖拽', () => {
    const { store } = renderWithStore(<LayerPanel />, { doc: threeNodeDoc() });
    const eye = screen.getByTestId('layer-eye-b');
    fireEvent.pointerDown(eye, { button: 0, clientY: 42, pointerId: 1 });
    fireEvent.pointerMove(window, { clientY: 120, pointerId: 1 });
    fireEvent.pointerUp(window, { clientY: 120, pointerId: 1 });
    expect(nodeOrder(store)).toEqual(['a', 'b', 'c']);
  });
});
