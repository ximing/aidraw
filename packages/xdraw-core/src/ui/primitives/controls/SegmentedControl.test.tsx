// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SegmentedControl } from './SegmentedControl';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

const OPTIONS = [
  { value: 'left', icon: <svg data-icon="left" />, label: '左对齐' },
  { value: 'center', icon: <svg data-icon="center" />, label: '居中' },
  { value: 'right', icon: <svg data-icon="right" />, label: '右对齐' },
] as const;

describe('SegmentedControl', () => {
  it('渲染全部段：图标 + title/aria-label，容器带外框 token', () => {
    render(<SegmentedControl value="left" options={[...OPTIONS]} onChange={() => {}} testid="seg" />);
    const group = screen.getByTestId('seg');
    expect(group.getAttribute('role')).toBe('group');
    expect(group.className).toContain('border-[var(--input-border)]');
    expect(group.className).toContain('rounded-[var(--radius-s)]');
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0]!.getAttribute('aria-label')).toBe('左对齐');
    expect(buttons[0]!.getAttribute('title')).toBe('左对齐');
    expect(buttons[0]!.querySelector('[data-icon="left"]')).not.toBeNull();
  });

  it('选中段 aria-pressed=true 且 accent 高亮，未选中段带 hover 底色', () => {
    render(<SegmentedControl value="center" options={[...OPTIONS]} onChange={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]!.className).toContain('bg-[var(--accent-muted)]');
    expect(buttons[1]!.className).toContain('text-[var(--accent)]');
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(buttons[0]!.className).toContain('hover:bg-[var(--hover-bg)]');
  });

  it('点击段触发 onChange（段值）', () => {
    const onChange = vi.fn();
    render(<SegmentedControl value="left" options={[...OPTIONS]} onChange={onChange} />);
    fireEvent.click(screen.getAllByRole('button')[2]!);
    expect(onChange).toHaveBeenCalledWith('right');
  });

  it('段间分隔：非首段带左边框；每段高 --control-h', () => {
    render(<SegmentedControl value="left" options={[...OPTIONS]} onChange={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]!.className).not.toContain('border-l');
    expect(buttons[1]!.className).toContain('border-l');
    expect(buttons[2]!.className).toContain('border-l');
    expect(buttons[0]!.className).toContain('h-[var(--control-h)]');
  });

  it('disabled：全部段禁用，点击不触发 onChange', () => {
    const onChange = vi.fn();
    render(<SegmentedControl value="left" options={[...OPTIONS]} onChange={onChange} disabled />);
    const buttons = screen.getAllByRole('button') as HTMLButtonElement[];
    for (const b of buttons) expect(b.disabled).toBe(true);
    fireEvent.click(buttons[1]!);
    expect(onChange).not.toHaveBeenCalled();
  });
});
