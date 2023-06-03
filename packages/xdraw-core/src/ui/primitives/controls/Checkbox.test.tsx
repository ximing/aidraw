// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Checkbox } from './Checkbox';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

describe('Checkbox', () => {
  it('受控渲染：checked 反映到原生 input，label 文本输出', () => {
    render(<Checkbox checked={true} onChange={() => {}} label="虚线" />);
    const input = screen.getByRole('checkbox') as HTMLInputElement;
    expect(input.checked).toBe(true);
    expect(screen.getByText('虚线')).not.toBeNull();
  });

  it('点击切换：onChange 收到目标态', () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} label="箭头" />);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('checked 时方框带 accent 底与对勾 SVG，未选中无对勾', () => {
    const { container, rerender } = render(<Checkbox checked={false} onChange={() => {}} />);
    const box = container.querySelector('span[aria-hidden]')!;
    expect(box.className).toContain('border-[var(--input-border)]');
    expect(box.className).toContain('peer-checked:bg-[var(--accent)]');
    expect(box.querySelector('svg')).toBeNull();
    rerender(<Checkbox checked={true} onChange={() => {}} />);
    expect(box.querySelector('svg')).not.toBeNull();
  });

  it('focus-visible 环经 peer 转发到方框', () => {
    const { container } = render(<Checkbox checked={false} onChange={() => {}} />);
    const box = container.querySelector('span[aria-hidden]')!;
    expect(box.className).toContain('peer-focus-visible:shadow-[0_0_0_2px_var(--focus-ring)]');
  });

  it('disabled：input 禁用、点击不触发 onChange', () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} disabled label="锁定" />);
    const input = screen.getByRole('checkbox') as HTMLInputElement;
    expect(input.disabled).toBe(true);
    fireEvent.click(input);
    expect(onChange).not.toHaveBeenCalled();
  });
});
