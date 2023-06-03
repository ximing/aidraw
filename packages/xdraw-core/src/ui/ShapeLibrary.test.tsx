// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ShapeLibrary } from './ShapeLibrary';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

describe('ShapeLibrary', () => {
  it('侧栏：aside 消费 --sidebar-bg / --sidebar-text token（亮色浅底/暗色深底，v0.6）', () => {
    render(<ShapeLibrary />);
    const aside = screen.getByTestId('shape-library');
    expect(aside.style.background).toContain('var(--sidebar-bg)');
    expect(aside.style.color).toContain('var(--sidebar-text)');
  });

  it('渲染分组，形状项保留 data-shape-type + draggable（拖拽锚点）', () => {
    render(<ShapeLibrary />);
    // 分组标题
    expect(screen.getByText('基础')).not.toBeNull();
    expect(screen.getByText('流程图')).not.toBeNull();
    // 拖拽锚点逐字保留
    const rect = document.querySelector('[data-shape-type="rect"]') as HTMLElement;
    expect(rect).not.toBeNull();
    expect(rect.getAttribute('draggable')).toBe('true');
    const flow = document.querySelector('[data-shape-type="triangle"]') as HTMLElement;
    expect(flow).not.toBeNull();
    expect(flow.getAttribute('draggable')).toBe('true');
    // image 不出现在形状库
    expect(document.querySelector('[data-shape-type="image"]')).toBeNull();
  });

  it('分组折叠：默认展开，点 chevron 收起该组，再点展开', () => {
    render(<ShapeLibrary />);
    const toggle = screen.getByTestId('shape-group-toggle-基础');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[data-shape-type="rect"]')).not.toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('[data-shape-type="rect"]')).toBeNull();
    // 其他组不受影响
    expect(document.querySelector('[data-shape-type="triangle"]')).not.toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[data-shape-type="rect"]')).not.toBeNull();
  });

  it('整体折叠：collapsed 时宽度为 0，展开时 240px', () => {
    const { rerender } = render(<ShapeLibrary collapsed={false} />);
    expect(screen.getByTestId('shape-library').style.width).toBe('240px');
    rerender(<ShapeLibrary collapsed />);
    expect(screen.getByTestId('shape-library').style.width).toBe('0px');
  });

  it('aside 带 min-w-0：允许 flex item 缩到内容宽度以下（折叠实测为 0 的前提）', () => {
    // happy-dom 无真实布局，computed 宽度依赖浏览器验收；此处钉住结构前提：
    // flex item 默认 min-width:auto 会被内层 240px 内容撑住，min-w-0 才能缩到 0
    render(<ShapeLibrary collapsed />);
    const aside = screen.getByTestId('shape-library');
    expect(aside.className).toContain('min-w-0');
    expect(aside.className).toContain('overflow-hidden');
  });
});
