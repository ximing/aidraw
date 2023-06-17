// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { ZoomControls } from './ZoomControls';
import { useKeyboard } from '../hooks/useKeyboard';
import { renderWithStore } from '../test/renderWithStore';
import { createNode } from '../core/model/factories';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

/** 挂载全局快捷键（Esc 穿透/拦截断言依赖真实 handleKeyDown 路径） */
function Keyboard() {
  useKeyboard();
  return null;
}

function openMenu() {
  const utils = renderWithStore(
    <>
      <Keyboard />
      <ZoomControls />
    </>,
  );
  fireEvent.click(screen.getByTestId('zoom-menu'));
  expect(screen.getByTestId('zoom-preset-100')).not.toBeNull();
  return utils;
}

describe('ZoomControls 菜单开合', () => {
  it('% 按钮展开菜单（preset + 适应屏幕），aria-expanded 跟随', () => {
    openMenu();
    expect(screen.getByTestId('zoom-menu').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('zoom-preset-50')).not.toBeNull();
    expect(screen.getByTestId('zoom-preset-200')).not.toBeNull();
    expect(screen.getByTestId('zoom-preset-400')).not.toBeNull();
    expect(screen.getByTestId('zoom-fit')).not.toBeNull();
  });

  it('菜单打开时 Esc 关闭；不穿透清空选区（stopPropagation）', () => {
    const { store } = openMenu();
    // 预置选区：若 Esc 穿透到全局 handleKeyDown 会被清空
    store.getState().dispatch({
      steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }],
      addToHistory: false,
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('zoom-preset-100')).toBeNull();
    expect(screen.getByTestId('zoom-menu').getAttribute('aria-expanded')).toBe('false');
    expect(store.getState().state.selection.nodeIds).toEqual(['n1']);
  });

  it('菜单关闭时 Esc 不拦截（照常清空选区）', () => {
    const { store } = renderWithStore(
      <>
        <Keyboard />
        <ZoomControls />
      </>,
    );
    store.getState().dispatch({
      steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }],
      addToHistory: false,
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(store.getState().state.selection.nodeIds).toEqual([]);
  });

  it('外部 pointerdown 关闭保留', () => {
    openMenu();
    fireEvent.pointerDown(window);
    expect(screen.queryByTestId('zoom-preset-100')).toBeNull();
  });
});

describe('适应屏幕 fit', () => {
  it('fit 不计 hidden 节点（v4）：远端 hidden 不撑大内容 bbox', () => {
    const { store } = renderWithStore(
      <>
        <div data-testid="canvas" />
        <ZoomControls />
      </>,
    );
    // 画布桩 800×600（fit 视口尺寸来源）
    screen.getByTestId('canvas').getBoundingClientRect = () =>
      ({ x: 0, y: 0, left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, toJSON: () => ({}) }) as DOMRect;
    act(() => {
      const s = store.getState();
      const pageId = s.state.meta.currentPageId;
      s.dispatch({
        steps: [
          { kind: 'insertNode', pageId, node: createNode('rect', 0, 0, 'n1') }, // (0,0,120,80)
          { kind: 'insertNode', pageId, node: { ...createNode('rect', 10000, 10000, 'n2'), hidden: true } },
        ],
        label: '插入',
      });
    });
    fireEvent.click(screen.getByTestId('zoom-menu'));
    fireEvent.click(screen.getByTestId('zoom-fit'));
    // 内容仅 n1：fitViewport({0,0,120,80}, 800, 600) → zoom=1, x=60-400, y=40-300
    const vp = store.getState().viewport;
    expect(vp.zoom).toBe(1);
    expect(vp.x).toBeCloseTo(-340);
    expect(vp.y).toBeCloseTo(-260);
  });
});
