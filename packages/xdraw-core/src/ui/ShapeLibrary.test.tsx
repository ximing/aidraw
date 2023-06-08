// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, createEvent, cleanup } from '@testing-library/react';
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

  it('拖拽反馈：dragstart 出现幽灵预览（半透明 fixed 缩略图）+ 列表项 grabbing，dragover 跟随指针，dragend 移除', () => {
    render(<ShapeLibrary />);
    const item = document.querySelector('[data-shape-type="rect"]') as HTMLElement;
    expect(item.className).toContain('cursor-grab');
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', setDragImage: vi.fn() };
    // happy-dom 的 DragEvent 构造忽略 clientX/Y init：手工定义坐标
    const start = createEvent.dragStart(item, { dataTransfer });
    Object.defineProperty(start, 'clientX', { value: 10 });
    Object.defineProperty(start, 'clientY', { value: 20 });
    fireEvent(item, start);
    // 原有 dataTransfer 行为不变
    expect(dataTransfer.setData).toHaveBeenCalledWith('application/x-aidraw-shape', 'rect');
    // 幽灵预览：fixed + pointer-events-none + opacity-70 + 32×24 SVG，偏移指针 (12,12)
    const ghost = screen.getByTestId('shape-drag-ghost');
    expect(ghost.className).toContain('pointer-events-none');
    expect(ghost.className).toContain('fixed');
    expect(ghost.className).toContain('opacity-70');
    expect(ghost.querySelector('svg')).not.toBeNull();
    expect(ghost.style.left).toBe('22px');
    expect(ghost.style.top).toBe('32px');
    // 拖拽中列表项 grabbing
    expect(item.className).toContain('cursor-grabbing');
    // dragover 跟随指针
    const over = createEvent.dragOver(window);
    Object.defineProperty(over, 'clientX', { value: 100 });
    Object.defineProperty(over, 'clientY', { value: 200 });
    fireEvent(window, over);
    expect(screen.getByTestId('shape-drag-ghost').style.left).toBe('112px');
    expect(screen.getByTestId('shape-drag-ghost').style.top).toBe('212px');
    // dragend 移除幽灵 + 光标复位
    fireEvent.dragEnd(window);
    expect(screen.queryByTestId('shape-drag-ghost')).toBeNull();
    expect(item.className).toContain('cursor-grab');
    expect(item.className).not.toContain('cursor-grabbing');
  });

  it('拖拽反馈：drop 同样移除幽灵预览', () => {
    render(<ShapeLibrary />);
    const item = document.querySelector('[data-shape-type="rect"]') as HTMLElement;
    fireEvent.dragStart(item, { dataTransfer: { setData: vi.fn(), setDragImage: vi.fn() } });
    expect(screen.getByTestId('shape-drag-ghost')).not.toBeNull();
    fireEvent.drop(window);
    expect(screen.queryByTestId('shape-drag-ghost')).toBeNull();
  });
});
