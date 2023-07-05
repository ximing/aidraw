// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { IconButton } from './IconButton';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('IconButton', () => {
  it('renders icon with accessible label and testid', () => {
    render(<IconButton icon={<svg data-icon />} label="撤销" testid="undo-button" onClick={() => {}} />);
    const btn = screen.getByTestId('undo-button');
    expect(btn.getAttribute('aria-label')).toBe('撤销');
    expect(btn.querySelector('[data-icon]')).not.toBeNull();
  });

  it('disabled 态不触发 onClick 且 opacity 0.4', () => {
    const onClick = vi.fn();
    render(<IconButton icon={<svg />} label="删除" testid="del" onClick={onClick} disabled />);
    const btn = screen.getByTestId('del');
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
    expect(btn.className).toContain('opacity-40');
  });

  it('active 态带 aria-pressed=true', () => {
    render(<IconButton icon={<svg />} label="选择" testid="sel" active />);
    expect(screen.getByTestId('sel').getAttribute('aria-pressed')).toBe('true');
  });

  it('active=false 时输出 aria-pressed=false（显式 toggle）', () => {
    render(<IconButton icon={<svg />} label="选择" testid="sel" active={false} />);
    expect(screen.getByTestId('sel').getAttribute('aria-pressed')).toBe('false');
  });

  it('未传 active 时不输出 aria-pressed（纯动作按钮不误报 toggle）', () => {
    render(<IconButton icon={<svg />} label="删除" testid="del" />);
    expect(screen.getByTestId('del').getAttribute('aria-pressed')).toBeNull();
  });

  it('visualActive 只加高亮样式，不输出 aria-pressed（与 aria 解耦）', () => {
    render(<IconButton icon={<svg />} label="文件" testid="file" visualActive />);
    const btn = screen.getByTestId('file');
    expect(btn.className).toContain('bg-accent-bg');
    expect(btn.getAttribute('aria-pressed')).toBeNull();
  });

  it('haspopup/expanded 透传 aria-haspopup/aria-expanded', () => {
    render(<IconButton icon={<svg />} label="文件" testid="file" haspopup="menu" expanded={false} />);
    const btn = screen.getByTestId('file');
    expect(btn.getAttribute('aria-haspopup')).toBe('menu');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('hover 400ms 后显示 tooltip（fake timers）', () => {
    vi.useFakeTimers();
    render(<IconButton icon={<svg />} label="撤销" testid="undo" />);
    fireEvent.mouseEnter(screen.getByTestId('undo'));
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toBe('撤销');
    fireEvent.mouseLeave(screen.getByTestId('undo'));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('size lg 时按钮为 32×32，默认 md 为 28×28', () => {
    render(
      <>
        <IconButton icon={<svg />} label="a" testid="md" />
        <IconButton icon={<svg />} label="b" testid="lg" size="lg" />
      </>,
    );
    expect(screen.getByTestId('md').className).toContain('w-7');
    expect(screen.getByTestId('md').className).toContain('h-7');
    expect(screen.getByTestId('lg').className).toContain('w-8');
    expect(screen.getByTestId('lg').className).toContain('h-8');
  });

  it('title 属性作为无 JS 降级，默认可用 title prop 覆盖', () => {
    render(<IconButton icon={<svg />} label="撤销" testid="t" title="Undo (Ctrl+Z)" />);
    expect(screen.getByTestId('t').getAttribute('title')).toBe('Undo (Ctrl+Z)');
  });

  it('focus-visible 自定义焦点环（--focus-ring）且 outline-none', () => {
    render(<IconButton icon={<svg />} label="撤销" testid="undo" />);
    const cls = screen.getByTestId('undo').className;
    expect(cls).toContain('focus-visible:shadow-focus');
    expect(cls).toContain('outline-none');
  });

  it(':active 按压态：普通按钮带 pressed 底，属性 active 态不叠加（accent 优先）', () => {
    render(
      <>
        <IconButton icon={<svg />} label="动作" testid="plain" />
        <IconButton icon={<svg />} label="选择" testid="toggle" active />
      </>,
    );
    expect(screen.getByTestId('plain').className).toContain('enabled:active:bg-pressed');
    const toggleCls = screen.getByTestId('toggle').className;
    expect(toggleCls).toContain('bg-accent-bg');
    expect(toggleCls).not.toContain('pressed-bg');
  });

  it('图标色（规范 §6.2）：默认 text-icon，hover 提亮 text-primary；selected 常亮 text-accent 且不带 text-icon', () => {
    render(
      <>
        <IconButton icon={<svg />} label="动作" testid="plain" />
        <IconButton icon={<svg />} label="选择" testid="toggle" active />
      </>,
    );
    const plain = screen.getByTestId('plain').className;
    expect(plain).toContain('text-icon');
    expect(plain).toContain('hover:text-primary');
    const toggle = screen.getByTestId('toggle').className;
    expect(toggle).toContain('text-accent');
    expect(toggle).not.toContain('text-icon');
  });
});
