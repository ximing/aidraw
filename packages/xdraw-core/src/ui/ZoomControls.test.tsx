// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { screen, fireEvent, cleanup } from '@testing-library/react';
import { ZoomControls } from './ZoomControls';
import { useKeyboard } from '../hooks/useKeyboard';
import { renderWithStore } from '../test/renderWithStore';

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
