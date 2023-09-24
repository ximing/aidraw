// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Minimap } from './Minimap';
import { renderWithStore } from '../test/renderWithStore';
import { createNode } from '../core/model/factories';
import type { EditorStoreApi } from '../store/editorStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

/** 渲染 minimap + 一块 800×600 的画布桩（视口矩形尺寸来源）；单节点 (0,0,120,80) */
function setup() {
  const utils = renderWithStore(
    <>
      <div data-testid="canvas" />
      <Minimap />
    </>,
  );
  const canvas = screen.getByTestId('canvas');
  canvas.getBoundingClientRect = () =>
    ({ x: 0, y: 0, left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, toJSON: () => ({}) }) as DOMRect;
  const store = utils.store;
  act(() => {
    const s = store.getState();
    s.dispatch({
      steps: [{ kind: 'insertNode', pageId: s.state.meta.currentPageId, node: createNode('rect', 0, 0, 'n1') }],
      label: '插入',
    });
  });
  return utils;
}

const openMinimap = (store: EditorStoreApi) => {
  act(() => store.getState().setMinimapOpen(true));
};

describe('Minimap', () => {
  it('默认隐藏；minimapOpen 后渲染', () => {
    const { store } = setup();
    expect(screen.queryByTestId('minimap')).toBeNull();
    openMinimap(store);
    expect(screen.getByTestId('minimap')).not.toBeNull();
  });

  it('每节点一个 rect + 视口框', () => {
    const { store } = setup();
    openMinimap(store);
    const svg = screen.getByTestId('minimap').querySelector('svg')!;
    // 视口底色 + 1 个节点 rect + 视口描边
    expect(svg.querySelectorAll('rect').length).toBe(3);
    expect(screen.getByTestId('minimap-viewport')).not.toBeNull();
  });

  it('hidden 节点不渲染 rect（v4）：只画可见节点 + 视口框', () => {
    const { store } = setup();
    act(() => {
      const s = store.getState();
      s.dispatch({
        steps: [
          { kind: 'insertNode', pageId: s.state.meta.currentPageId, node: { ...createNode('rect', 300, 0, 'n2'), hidden: true } },
        ],
        label: '插入',
      });
    });
    openMinimap(store);
    const svg = screen.getByTestId('minimap').querySelector('svg')!;
    // 视口底色 + 1 个可见节点 rect + 视口描边（hidden 的 n2 不计）
    expect(svg.querySelectorAll('rect').length).toBe(3);
  });

  it('容器带 --shadow-1（raised 浮岛级）；右上角 × 关闭（setMinimapOpen(false)）', () => {
    const { store } = setup();
    openMinimap(store);
    const minimap = screen.getByTestId('minimap');
    expect(minimap.style.boxShadow).toBe('var(--shadow-float)');
    fireEvent.click(screen.getByTestId('minimap-close'));
    expect(store.getState().minimapOpen).toBe(false);
  });

  it('点击背景：视口居中到该点（zoom 不变）', () => {
    const { store } = setup();
    openMinimap(store);
    // 把视口挪远，让视口框离开点击区（此时点击即背景）
    act(() => store.getState().setViewport({ x: 1000, y: 1000, zoom: 1 }));
    const svg = screen.getByTestId('minimap').querySelector('svg')!;
    // 内容 (0,0,120,80)，scale=1.2，ox=8，oy=12；点击 svg (68,52) → 世界 (50, 33.33)
    fireEvent.pointerDown(svg, { clientX: 68, clientY: 52 });
    const vp = store.getState().viewport;
    expect(vp.zoom).toBe(1);
    // 画布 800×600：viewport.x = 50 - 400, y = 33.33 - 300
    expect(vp.x).toBeCloseTo(-350);
    expect(vp.y).toBeCloseTo(-266.67, 1);
  });

  it('拖视口框：按 delta/scale 平移', () => {
    const { store } = setup();
    openMinimap(store);
    const svg = screen.getByTestId('minimap').querySelector('svg')!;
    // 初始 viewport {0,0,1}，画布 800×600 → 视口框覆盖全图，任意点都是视口框内
    fireEvent.pointerDown(svg, { clientX: 30, clientY: 30, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 42, clientY: 36, pointerId: 1 });
    const vp = store.getState().viewport;
    expect(vp.x).toBeCloseTo(10); // 12 / 1.2
    expect(vp.y).toBeCloseTo(5); // 6 / 1.2
    expect(vp.zoom).toBe(1);
    fireEvent.pointerUp(svg, { pointerId: 1 });
  });

  it('指针事件不穿透到画布（stopPropagation）', () => {
    const { store } = setup();
    openMinimap(store);
    const svg = screen.getByTestId('minimap').querySelector('svg')!;
    const e = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 });
    const spy = vi.fn();
    document.addEventListener('pointerdown', spy);
    svg.dispatchEvent(e);
    // stopPropagation：文档级监听不应收到（React 合成 stopPropagation 会调原生 stopPropagation）
    expect(spy).not.toHaveBeenCalled();
    document.removeEventListener('pointerdown', spy);
  });
});
