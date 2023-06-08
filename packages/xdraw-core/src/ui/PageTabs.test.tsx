// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { PageTabs } from './PageTabs';
import { renderWithStore } from '../test/renderWithStore';
import { createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { DiagramDoc } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

function threePageDoc(): DiagramDoc {
  return {
    version: DOC_VERSION,
    name: 'test',
    pages: [createPage('P1', 'p1'), createPage('P2', 'p2'), createPage('P3', 'p3')],
  };
}

/** happy-dom 无布局：按 100px 等宽三连 tab 打桩（p1@0 / p2@100 / p3@200，中线 50/150/250） */
function stubTabRects() {
  const lefts: Record<string, number> = { p1: 0, p2: 100, p3: 200 };
  for (const [id, left] of Object.entries(lefts)) {
    const el = screen.getByTestId(`page-tab-${id}`);
    el.getBoundingClientRect = () =>
      ({ left, right: left + 100, width: 100, top: 0, bottom: 32, height: 32, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
  }
}

const pageOrder = (store: ReturnType<typeof renderWithStore>['store']) =>
  store.getState().state.doc.pages.map((p) => p.id);

function renderTabs() {
  const utils = renderWithStore(<PageTabs />, { doc: threePageDoc() });
  stubTabRects();
  return utils;
}

describe('PageTabs 拖拽排序', () => {
  it('向右拖过其余 tab 中线：松手落位，走 reorderPages 事务，undo 恢复顺序', () => {
    const { store } = renderTabs();
    const tab = screen.getByTestId('page-tab-p1');
    fireEvent.pointerDown(tab, { button: 0, clientX: 50, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 280, pointerId: 1 });
    // 拖拽中：被拖 tab 半透明跟随，其余左移让位
    expect(tab.dataset.dragging).toBe('true');
    expect(tab.style.transform).toBe('translateX(230px)');
    expect(tab.style.opacity).toBe('0.6');
    expect(screen.getByTestId('page-tab-p2').style.transform).toBe('translateX(-100px)');
    fireEvent.pointerUp(window, { clientX: 280, pointerId: 1 });
    expect(pageOrder(store)).toEqual(['p2', 'p3', 'p1']);
    act(() => store.getState().undo());
    expect(pageOrder(store)).toEqual(['p1', 'p2', 'p3']);
    act(() => store.getState().redo());
    expect(pageOrder(store)).toEqual(['p2', 'p3', 'p1']);
  });

  it('向前拖到最前：插入位 0', () => {
    const { store } = renderTabs();
    fireEvent.pointerDown(screen.getByTestId('page-tab-p3'), { button: 0, clientX: 250, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 10, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 10, pointerId: 1 });
    expect(pageOrder(store)).toEqual(['p3', 'p1', 'p2']);
  });

  it('位移未超阈值（<4px）：不进入拖拽，点击切换行为不变', () => {
    const { store } = renderTabs();
    const tab = screen.getByTestId('page-tab-p2');
    fireEvent.pointerDown(tab, { button: 0, clientX: 150, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 153, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 153, pointerId: 1 });
    fireEvent.click(tab);
    expect(pageOrder(store)).toEqual(['p1', 'p2', 'p3']); // 顺序未变
    expect(store.getState().state.meta.currentPageId).toBe('p2'); // 正常切换
    expect(store.getState().past).toHaveLength(1); // 仅切换一条历史（无空拖拽事务）
  });

  it('拖拽落位吞掉随后的 click：不触发切换页面', () => {
    const { store } = renderTabs();
    const tab = screen.getByTestId('page-tab-p1');
    fireEvent.pointerDown(tab, { button: 0, clientX: 50, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 280, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 280, pointerId: 1 });
    fireEvent.click(tab); // pointerup 后浏览器照例派发 click
    expect(store.getState().state.meta.currentPageId).toBe('p1'); // 未切换（p1 仍是当前页）
  });

  it('pointercancel 取消拖拽：不落位、无历史', () => {
    const { store } = renderTabs();
    fireEvent.pointerDown(screen.getByTestId('page-tab-p1'), { button: 0, clientX: 50, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 280, pointerId: 1 });
    fireEvent.pointerCancel(window, { pointerId: 1 });
    expect(pageOrder(store)).toEqual(['p1', 'p2', 'p3']);
    expect(store.getState().past).toHaveLength(0);
  });
});

describe('PageTabs 既有行为零回归', () => {
  it('点击切换 / 双击改名 / × 删除', () => {
    const { store } = renderTabs();
    // 双击改名
    fireEvent.doubleClick(screen.getByTestId('page-tab-p1'));
    const input = screen.getByTestId('page-rename-input');
    fireEvent.change(input, { target: { value: '首页' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(store.getState().state.doc.pages[0].name).toBe('首页');
    // 点击切换
    fireEvent.click(screen.getByTestId('page-tab-p2'));
    expect(store.getState().state.meta.currentPageId).toBe('p2');
    // × 删除
    fireEvent.click(screen.getByTestId('page-delete-p3'));
    expect(pageOrder(store)).toEqual(['p1', 'p2']);
  });
});
