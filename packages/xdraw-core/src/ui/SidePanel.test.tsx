// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { screen, fireEvent, cleanup } from '@testing-library/react';
import { SidePanel } from './SidePanel';
import { renderWithStore } from '../test/renderWithStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

describe('SidePanel 外壳', () => {
  it('aside 消费 --sidebar-bg / --sidebar-text token（亮色浅底/暗色深底，v0.6）', () => {
    renderWithStore(<SidePanel />);
    const aside = screen.getByTestId('side-panel');
    expect(aside.style.background).toContain('var(--sidebar-bg)');
    expect(aside.style.color).toContain('var(--sidebar-text)');
  });

  it('整体折叠：collapsed 时宽度为 0，展开时 240px', () => {
    const { rerender } = renderWithStore(<SidePanel collapsed={false} />);
    expect(screen.getByTestId('side-panel').style.width).toBe('240px');
    rerender(<SidePanel collapsed />);
    expect(screen.getByTestId('side-panel').style.width).toBe('0px');
  });

  it('aside 带 min-w-0：允许 flex item 缩到内容宽度以下（折叠实测为 0 的前提）', () => {
    // happy-dom 无真实布局，computed 宽度依赖浏览器验收；此处钉住结构前提：
    // flex item 默认 min-width:auto 会被内层 240px 内容撑住，min-w-0 才能缩到 0
    renderWithStore(<SidePanel collapsed />);
    const aside = screen.getByTestId('side-panel');
    expect(aside.className).toContain('min-w-0');
    expect(aside.className).toContain('overflow-hidden');
  });
});

describe('SidePanel tab 切换', () => {
  it('默认「形状」tab：渲染形状库内容，图层面板不出现', () => {
    renderWithStore(<SidePanel />);
    expect(screen.getByTestId('side-tab-shapes').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('side-tab-layers').getAttribute('aria-selected')).toBe('false');
    expect(screen.getByTestId('shape-library')).not.toBeNull();
    expect(screen.queryByTestId('layer-panel')).toBeNull();
  });

  it('点「图层」切到图层面板，再点「形状」切回；tab 状态为组件本地（rerender 保持）', () => {
    renderWithStore(<SidePanel />);
    fireEvent.click(screen.getByTestId('side-tab-layers'));
    expect(screen.getByTestId('side-tab-layers').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('layer-panel')).not.toBeNull();
    expect(screen.queryByTestId('shape-library')).toBeNull();
    // 空文档（默认一页无节点）显示空态
    expect(screen.getByTestId('layer-empty')).not.toBeNull();

    fireEvent.click(screen.getByTestId('side-tab-shapes'));
    expect(screen.getByTestId('shape-library')).not.toBeNull();
    expect(screen.queryByTestId('layer-panel')).toBeNull();
  });
});
