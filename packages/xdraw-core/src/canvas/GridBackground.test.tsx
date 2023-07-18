// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, act } from '@testing-library/react';
import { GridBackground } from './GridBackground';
import { Canvas } from './Canvas';
import { renderWithStore } from '../test/renderWithStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

/** GridBackground 输出的是 SVG 片段（defs+rect），须裹 svg 渲染 */
function renderGrid() {
  return renderWithStore(
    <svg>
      <GridBackground />
    </svg>,
  );
}

describe('GridBackground', () => {
  it('zoom=1：细点 pattern 步长 10，主点 pattern 步长 100（10×）', () => {
    const { container } = renderGrid();
    const dots = container.querySelector('#grid-dots')!;
    const major = container.querySelector('#grid-dots-major')!;
    expect(dots.getAttribute('width')).toBe('10');
    expect(dots.getAttribute('height')).toBe('10');
    expect(major.getAttribute('width')).toBe('100');
    expect(major.getAttribute('height')).toBe('100');
  });

  it('zoom 跨档：pattern 步长随之切换（0.5→20，0.1→100），主点恒为 10×', () => {
    const { container, store } = renderGrid();
    act(() => {
      store.getState().setViewport({ x: 0, y: 0, zoom: 0.5 });
    });
    expect(container.querySelector('#grid-dots')!.getAttribute('width')).toBe('20');
    expect(container.querySelector('#grid-dots-major')!.getAttribute('width')).toBe('200');
    act(() => {
      store.getState().setViewport({ x: 0, y: 0, zoom: 0.1 });
    });
    expect(container.querySelector('#grid-dots')!.getAttribute('width')).toBe('100');
    expect(container.querySelector('#grid-dots-major')!.getAttribute('width')).toBe('1000');
  });

  it('点半径按屏幕尺寸恒定换算：世界单位半径 = 屏幕半径 / zoom', () => {
    const { container, store } = renderGrid();
    expect(container.querySelector('#grid-dots circle')!.getAttribute('r')).toBe('1.4');
    expect(container.querySelector('#grid-dots-major > circle')!.getAttribute('r')).toBe('2.4');
    act(() => {
      store.getState().setViewport({ x: 0, y: 0, zoom: 2 });
    });
    expect(container.querySelector('#grid-dots circle')!.getAttribute('r')).toBe('0.7');
    expect(container.querySelector('#grid-dots-major > circle')!.getAttribute('r')).toBe('1.2');
  });

  it('点色走 token：细点 --grid-line，主点 --grid-line-strong', () => {
    const { container } = renderGrid();
    expect(container.querySelector('#grid-dots circle')!.getAttribute('fill')).toBe('var(--grid-line)');
    expect(container.querySelector('#grid-dots-major > circle')!.getAttribute('fill')).toBe('var(--grid-line-strong)');
  });

  it('gridVisible=false 时 Canvas 不渲染网格；恢复 true 后重新出现', () => {
    const { container, store } = renderWithStore(<Canvas />);
    expect(container.querySelector('#grid-dots')).not.toBeNull();
    act(() => {
      store.getState().setGridVisible(false);
    });
    expect(container.querySelector('#grid-dots')).toBeNull();
    act(() => {
      store.getState().setGridVisible(true);
    });
    expect(container.querySelector('#grid-dots')).not.toBeNull();
  });
});
