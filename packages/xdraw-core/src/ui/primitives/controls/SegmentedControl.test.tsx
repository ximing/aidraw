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
  it('渲染全部段：图标 + title/aria-label；容器为下沉轨道（bg-track + rounded-m + p-0.5）', () => {
    render(<SegmentedControl value="left" options={[...OPTIONS]} onChange={() => {}} testid="seg" />);
    const group = screen.getByTestId('seg');
    expect(group.getAttribute('role')).toBe('group');
    expect(group.className).toContain('bg-track');
    expect(group.className).toContain('rounded-m');
    expect(group.className).toContain('p-0.5');
    expect(group.className).toContain('h-control-m');
    // 浮起式无容器外框、无段间分隔
    expect(group.className).not.toContain('border');
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0]!.getAttribute('aria-label')).toBe('左对齐');
    expect(buttons[0]!.getAttribute('title')).toBe('左对齐');
    expect(buttons[0]!.querySelector('[data-icon="left"]')).not.toBeNull();
  });

  it('选中段浮起：bg-panel + shadow-1 + text-primary；未选中段次要文字 + hover 底', () => {
    render(<SegmentedControl value="center" options={[...OPTIONS]} onChange={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]!.className).toContain('bg-panel');
    expect(buttons[1]!.className).toContain('shadow-1');
    expect(buttons[1]!.className).toContain('text-primary');
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(buttons[0]!.className).toContain('text-secondary');
    expect(buttons[0]!.className).toContain('hover:bg-hover');
  });

  it('段无分隔边框；选项 radius-s + 100ms 过渡（bg + shadow + color）；焦点环外层 shadow-focus', () => {
    render(<SegmentedControl value="left" options={[...OPTIONS]} onChange={() => {}} />);
    const buttons = screen.getAllByRole('button');
    for (const b of buttons) {
      expect(b.className).not.toContain('border-l');
      expect(b.className).toContain('rounded-s');
      expect(b.className).toContain('transition-[background-color,box-shadow,color]');
      expect(b.className).toContain('duration-[var(--dur-fast)]');
      expect(b.className).toContain('focus-visible:shadow-focus');
    }
  });

  it('点击段触发 onChange（段值）', () => {
    const onChange = vi.fn();
    render(<SegmentedControl value="left" options={[...OPTIONS]} onChange={onChange} />);
    fireEvent.click(screen.getAllByRole('button')[2]!);
    expect(onChange).toHaveBeenCalledWith('right');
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
