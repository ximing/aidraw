// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Button } from './Button';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

describe('Button', () => {
  it('渲染文字按钮：默认 secondary + m，type=button，圆角/字重/过渡 token', () => {
    render(<Button testid="b">保存</Button>);
    const btn = screen.getByTestId('b');
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.getAttribute('type')).toBe('button');
    expect(btn.textContent).toBe('保存');
    const cls = btn.className;
    // 公共骨架
    expect(cls).toContain('rounded-m');
    expect(cls).toContain('font-medium');
    expect(cls).toContain('gap-1.5');
    expect(cls).toContain('outline-none');
    expect(cls).toContain('focus-visible:shadow-focus');
    expect(cls).toContain('duration-[var(--dur-fast)]');
    // 默认 variant=secondary
    expect(cls).toContain('bg-panel');
    expect(cls).toContain('border-line-strong');
    expect(cls).toContain('text-primary');
    // 默认 size=m
    expect(cls).toContain('h-control-m');
    expect(cls).toContain('px-3');
    expect(cls).toContain('text-body');
  });

  it('variant=primary：accent 实心 + contrast 字 + hover/pressed accent 系', () => {
    render(<Button testid="b" variant="primary">确定</Button>);
    const cls = screen.getByTestId('b').className;
    expect(cls).toContain('bg-accent');
    expect(cls).toContain('text-accent-contrast');
    expect(cls).toContain('hover:bg-accent-hover');
    expect(cls).toContain('enabled:active:bg-accent-pressed');
  });

  it('variant=secondary：panel 底 + 强描边，hover 换 hover 底/边框，pressed 压底', () => {
    render(<Button testid="b" variant="secondary">取消</Button>);
    const cls = screen.getByTestId('b').className;
    expect(cls).toContain('bg-panel');
    expect(cls).toContain('border');
    expect(cls).toContain('border-line-strong');
    expect(cls).toContain('hover:bg-hover');
    expect(cls).toContain('hover:border-line-hover');
    expect(cls).toContain('enabled:active:bg-pressed');
  });

  it('variant=ghost：透明底（无 border/bg-panel），hover/pressed 灰底', () => {
    render(<Button testid="b" variant="ghost">更多</Button>);
    const cls = screen.getByTestId('b').className;
    expect(cls).not.toContain('border-line-strong');
    expect(cls).not.toContain('bg-panel');
    expect(cls).toContain('text-primary');
    expect(cls).toContain('hover:bg-hover');
    expect(cls).toContain('enabled:active:bg-pressed');
  });

  it('variant=danger：danger 实心 + 白字，hover/pressed 加深，焦点环 danger 系', () => {
    render(<Button testid="b" variant="danger">删除</Button>);
    const cls = screen.getByTestId('b').className;
    expect(cls).toContain('bg-danger');
    expect(cls).toContain('text-accent-contrast');
    expect(cls).toContain('hover:bg-danger-hover');
    expect(cls).toContain('enabled:active:bg-danger-pressed');
    expect(cls).toContain('focus-visible:shadow-focus-danger');
    expect(cls).not.toContain('focus-visible:shadow-focus ');
  });

  it('variant=danger-ghost：透明底 danger 字，hover danger-bg，pressed 加深 alpha', () => {
    render(<Button testid="b" variant="danger-ghost">清空</Button>);
    const cls = screen.getByTestId('b').className;
    expect(cls).not.toContain('bg-danger ');
    expect(cls).toContain('text-danger');
    expect(cls).toContain('hover:bg-danger-bg');
    expect(cls).toContain('enabled:active:bg-danger-bg-strong');
    expect(cls).toContain('focus-visible:shadow-focus-danger');
  });

  it('size 三档：s=h-control-s px-2 / m=h-control-m px-3 / l=h-control-l px-4 text-title', () => {
    render(
      <>
        <Button testid="s" size="s">小</Button>
        <Button testid="m" size="m">中</Button>
        <Button testid="l" size="l">大</Button>
      </>,
    );
    const s = screen.getByTestId('s').className;
    expect(s).toContain('h-control-s');
    expect(s).toContain('px-2');
    expect(s).toContain('text-body');
    const m = screen.getByTestId('m').className;
    expect(m).toContain('h-control-m');
    expect(m).toContain('px-3');
    const l = screen.getByTestId('l').className;
    expect(l).toContain('h-control-l');
    expect(l).toContain('px-4');
    expect(l).toContain('text-title');
  });

  it('icon 渲染在文字前，16px 容器且不缩', () => {
    render(<Button testid="b" icon={<svg data-icon="plus" />}>新建</Button>);
    const btn = screen.getByTestId('b');
    const iconWrap = btn.querySelector('[data-icon="plus"]')?.parentElement;
    expect(iconWrap).not.toBeNull();
    expect(iconWrap!.className).toContain('size-4');
    expect(iconWrap!.className).toContain('shrink-0');
    // icon 在文本之前
    expect(btn.firstElementChild).toBe(iconWrap);
  });

  it('disabled：opacity-40 且点击不触发 onClick', () => {
    const onClick = vi.fn();
    render(<Button testid="b" disabled onClick={onClick}>保存</Button>);
    const btn = screen.getByTestId('b') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.className).toContain('disabled:opacity-40');
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('点击触发 onClick', () => {
    const onClick = vi.fn();
    render(<Button testid="b" onClick={onClick}>保存</Button>);
    fireEvent.click(screen.getByTestId('b'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('full：占满父容器宽；type 可覆盖为 submit', () => {
    render(<Button testid="b" full type="submit">提交</Button>);
    const btn = screen.getByTestId('b');
    expect(btn.className).toContain('w-full');
    expect(btn.getAttribute('type')).toBe('submit');
  });
});
