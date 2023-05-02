// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import { AidrawEditor, type AidrawEditorProps } from './AidrawEditor';
import type { AidrawHandle } from './handle';
import { createNode } from '../core/model/factories';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);
afterEach(() => vi.restoreAllMocks());

/**
 * 同页挂载两个编辑器（各裹一层 slot 以便 within 作用域查询）。
 * 每个 AidrawEditor 经 useState 持独立 store 实例——本文件验证实例间零串扰。
 */
function renderTwo(propsA: AidrawEditorProps = {}, propsB: AidrawEditorProps = {}) {
  let ha: AidrawHandle | null = null;
  let hb: AidrawHandle | null = null;
  render(
    <div>
      <div data-testid="slot-a">
        <AidrawEditor
          {...propsA}
          onReady={(x) => {
            ha = x;
            propsA.onReady?.(x);
          }}
        />
      </div>
      <div data-testid="slot-b">
        <AidrawEditor
          {...propsB}
          onReady={(x) => {
            hb = x;
            propsB.onReady?.(x);
          }}
        />
      </div>
    </div>,
  );
  // 编辑器根 div（xdraw-root）是 slot 的唯一子元素
  const rootA = screen.getByTestId('slot-a').firstElementChild as HTMLElement;
  const rootB = screen.getByTestId('slot-b').firstElementChild as HTMLElement;
  return {
    rootA,
    rootB,
    h: {
      a: () => ha as unknown as AidrawHandle,
      b: () => hb as unknown as AidrawHandle,
    },
  };
}

/** 逐根元素 stub getBoundingClientRect：A 画布 (0,0,800,600)，B 画布 (800,0,400,300)，其余零矩形 */
function stubCanvasRects(rootA: HTMLElement, rootB: HTMLElement) {
  const rect = (left: number, top: number, width: number, height: number): DOMRect =>
    ({
      x: left,
      y: top,
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      toJSON: () => ({}),
    }) as DOMRect;
  // happy-dom 把 getBoundingClientRect 定义在 Element.prototype（全局 HTMLElement 不在元素原型链上），
  // 须从实际元素沿原型链找到持有者再打桩
  let proto: object | null = rootA;
  while (proto && !Object.prototype.hasOwnProperty.call(proto, 'getBoundingClientRect')) {
    proto = Object.getPrototypeOf(proto);
  }
  vi.spyOn(proto as Element, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (rootA.contains(this)) return rect(0, 0, 800, 600);
    if (rootB.contains(this)) return rect(800, 0, 400, 300);
    return rect(0, 0, 0, 0);
  });
}

describe('多实例：同页两个 AidrawEditor', () => {
  it('状态隔离：实例 A dispatch 只影响自身文档', () => {
    const { h } = renderTwo();
    act(() => {
      h.a().dispatch({
        steps: [
          { kind: 'insertNode', pageId: h.a().getState().meta.currentPageId, node: createNode('rect', 10, 20, 'a1') },
        ],
        label: 'A 插入矩形',
      });
    });
    expect(Object.keys(h.a().getState().doc.pages[0].nodes)).toEqual(['a1']);
    expect(Object.keys(h.b().getState().doc.pages[0].nodes)).toHaveLength(0);
  });

  it('历史隔离：撤销/重做栈各自独立', () => {
    const { h } = renderTwo();
    act(() => {
      h.a().dispatch({
        steps: [
          { kind: 'insertNode', pageId: h.a().getState().meta.currentPageId, node: createNode('rect', 0, 0, 'a1') },
        ],
        label: 'A1',
      });
    });
    act(() => {
      h.b().dispatch({
        steps: [
          { kind: 'insertNode', pageId: h.b().getState().meta.currentPageId, node: createNode('rect', 0, 0, 'b1') },
        ],
        label: 'B1',
      });
    });
    expect(h.a().getHistory().past).toEqual(['A1']);
    expect(h.b().getHistory().past).toEqual(['B1']);

    act(() => h.a().undo());
    expect(h.a().getHistory().past).toEqual([]);
    expect(h.a().getHistory().future).toEqual(['A1']);
    // B 的历史不受 A 撤销影响
    expect(h.b().getHistory().past).toEqual(['B1']);
    expect(h.b().getHistory().future).toEqual([]);
    expect(Object.keys(h.b().getState().doc.pages[0].nodes)).toEqual(['b1']);
  });

  it('主题独立：一 dark 一 light，实例内切换不串扰', () => {
    const { rootA, rootB } = renderTwo({ theme: 'dark' });
    expect(rootA.className).toContain('dark');
    expect(rootB.className).not.toContain('dark');

    // A 内部切回 light（无 onThemeChange 时编辑器自切换），B 不受影响
    fireEvent.click(within(rootA).getByTestId('theme-toggle'));
    expect(rootA.className).not.toContain('dark');
    expect(rootB.className).not.toContain('dark');

    // B 切 dark，A 保持 light
    fireEvent.click(within(rootB).getByTestId('theme-toggle'));
    expect(rootB.className).toContain('dark');
    expect(rootA.className).not.toContain('dark');
  });

  it('画布中心插入（rail-text）按本实例画布矩形定位', () => {
    const { h, rootA, rootB } = renderTwo();
    stubCanvasRects(rootA, rootB);
    fireEvent.click(within(rootB).getByTestId('rail-text'));
    const nodesB = Object.values(h.b().getState().doc.pages[0].nodes);
    expect(nodesB).toHaveLength(1);
    // B 画布 rect (800,0,400,300) → 屏幕中心 (1000,150)；text 默认 120×32、网格吸附 10
    expect([nodesB[0]!.x, nodesB[0]!.y]).toEqual([940, 130]);
    // 实例 A 文档不受影响
    expect(Object.keys(h.a().getState().doc.pages[0].nodes)).toHaveLength(0);
  });

  it('适应屏幕（zoom-fit）只作用于本实例视口', () => {
    const { h, rootA, rootB } = renderTwo();
    stubCanvasRects(rootA, rootB);
    act(() => {
      h.b().dispatch({
        steps: [
          { kind: 'insertNode', pageId: h.b().getState().meta.currentPageId, node: createNode('rect', 100, 100, 'b1') },
        ],
        label: '插入',
      });
    });
    fireEvent.click(within(rootB).getByTestId('zoom-menu'));
    fireEvent.click(within(rootB).getByTestId('zoom-fit'));
    // 内容 (100,100,120,80) 适配 B 视口 400×300：zoom 封顶 1，居中 → x=-40, y=-10
    expect(h.b().getViewport()).toEqual({ x: -40, y: -10, zoom: 1 });
    // A 视口保持初始值
    expect(h.a().getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});
