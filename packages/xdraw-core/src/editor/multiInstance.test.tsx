// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import { AidrawEditor, type AidrawEditorProps } from './AidrawEditor';
import type { AidrawHandle } from './handle';
import { createNode } from '../core/model/factories';
import { resetClipboard } from '../store/clipboard';
import { insertImageFile } from '../canvas/insertImage';

// 图片插入探测：粘贴隔离用例只断言「是否消费」，不走真实 FileReader/解码
vi.mock('../canvas/insertImage', () => ({ insertImageFile: vi.fn() }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  resetClipboard();
  vi.mocked(insertImageFile).mockClear();
});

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

describe('多实例输入隔离：键盘/剪贴板/图片粘贴按活动实例分发', () => {
  const keydown = (init: KeyboardEventInit) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));

  const insertNode = (hh: () => AidrawHandle, id: string) => {
    act(() => {
      hh().dispatch({
        steps: [{ kind: 'insertNode', pageId: hh().getState().meta.currentPageId, node: createNode('rect', 0, 0, id) }],
        label: '插入',
      });
    });
  };

  const nodeCount = (hh: () => AidrawHandle) => Object.keys(hh().getState().doc.pages[0].nodes).length;

  it('键盘：两实例均未激活时快捷键不响应；pointerdown 激活后仅活动实例响应', () => {
    const { h, rootA, rootB } = renderTwo();
    insertNode(h.a, 'a1');
    insertNode(h.b, 'b1');

    // 安全默认：从未交互过任何实例 → Ctrl+Z 谁都不撤
    keydown({ key: 'z', ctrlKey: true });
    expect(nodeCount(h.a)).toBe(1);
    expect(nodeCount(h.b)).toBe(1);

    // 激活 A → 撤销只落在 A
    fireEvent.pointerDown(rootA);
    keydown({ key: 'z', ctrlKey: true });
    expect(nodeCount(h.a)).toBe(0);
    expect(nodeCount(h.b)).toBe(1);

    // 激活 B → 撤销只落在 B
    fireEvent.pointerDown(rootB);
    keydown({ key: 'z', ctrlKey: true });
    expect(nodeCount(h.b)).toBe(0);
  });

  it('剪贴板：payload 跨实例共享（A 复制 B 粘贴），偏移阶梯按实例各自累计', () => {
    const { h, rootA, rootB } = renderTwo();
    insertNode(h.a, 'a1');
    act(() => {
      h.a().dispatch({
        steps: [{ kind: 'setSelection', selection: { nodeIds: ['a1'], edgeIds: [] } }],
        addToHistory: false,
      });
    });

    fireEvent.pointerDown(rootA);
    keydown({ key: 'c', ctrlKey: true });

    // B 连贴两次：偏移 16 / 32
    fireEvent.pointerDown(rootB);
    keydown({ key: 'v', ctrlKey: true });
    keydown({ key: 'v', ctrlKey: true });
    const xsB = Object.values(h.b().getState().doc.pages[0].nodes).map((n) => n.x).sort((x, y) => x - y);
    expect(xsB).toEqual([16, 32]);

    // A 再贴：A 自己的计数从 16 起（复制时已清零）
    fireEvent.pointerDown(rootA);
    keydown({ key: 'v', ctrlKey: true });
    const xsA = Object.values(h.a().getState().doc.pages[0].nodes).map((n) => n.x).sort((x, y) => x - y);
    expect(xsA).toEqual([0, 16]);
  });

  it('图片粘贴：仅活动实例消费 paste 事件', () => {
    const { rootA } = renderTwo();
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const firePaste = () => {
      const e = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'clipboardData', {
        value: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }] },
      });
      window.dispatchEvent(e);
    };

    // 未激活任何实例 → 不消费
    firePaste();
    expect(insertImageFile).not.toHaveBeenCalled();

    // 激活 A → A 消费
    fireEvent.pointerDown(rootA);
    firePaste();
    expect(insertImageFile).toHaveBeenCalledTimes(1);
  });
});

describe('多实例输入隔离补充', () => {
  it('minimap 开关按实例隔离：A 打开不影响 B', () => {
    const { rootA, rootB } = renderTwo();
    fireEvent.click(within(rootA).getByTestId('minimap-toggle'));
    expect(within(rootA).getByTestId('minimap')).not.toBeNull();
    expect(within(rootB).queryByTestId('minimap')).toBeNull();
  });
});
