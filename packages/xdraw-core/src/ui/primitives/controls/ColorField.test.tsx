// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { screen, fireEvent, cleanup } from '@testing-library/react';
import { ColorField } from './ColorField';
import { renderWithStore } from '../../../test/renderWithStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

describe('ColorField 原生取色器', () => {
  it('非法值回落 #ffffff', () => {
    const { container } = renderWithStore(<ColorField value="not-a-color" onValue={() => {}} />);
    const input = container.querySelector<HTMLInputElement>('input[type="color"]')!;
    expect(input.value).toBe('#ffffff');
  });

  it('合法 hex 原样透传，onChange 触发 onValue', () => {
    const onValue = vi.fn();
    const { container } = renderWithStore(<ColorField value="#ff0000" onValue={onValue} />);
    const input = container.querySelector<HTMLInputElement>('input[type="color"]')!;
    expect(input.value).toBe('#ff0000');
    fireEvent.change(input, { target: { value: '#00ff00' } });
    expect(onValue).toHaveBeenCalledWith('#00ff00');
  });
});

describe('ColorField hex 文本输入', () => {
  it('合法 #rrggbb 乐观提交（统一小写）', () => {
    const onValue = vi.fn();
    renderWithStore(<ColorField value="#ff0000" onValue={onValue} />);
    const hex = screen.getByLabelText('颜色 hex 值') as HTMLInputElement;
    fireEvent.focus(hex);
    fireEvent.change(hex, { target: { value: '#00FF00' } });
    expect(onValue).toHaveBeenCalledWith('#00ff00');
  });

  it('非法输入不提交，blur 后回滚为现值', () => {
    const onValue = vi.fn();
    renderWithStore(<ColorField value="#ff0000" onValue={onValue} />);
    const hex = screen.getByLabelText('颜色 hex 值') as HTMLInputElement;
    fireEvent.focus(hex);
    fireEvent.change(hex, { target: { value: '#12' } });
    expect(hex.value).toBe('#12'); // 草稿回显
    expect(onValue).not.toHaveBeenCalled();
    fireEvent.blur(hex);
    expect(hex.value).toBe('#ff0000'); // 回滚
    expect(onValue).not.toHaveBeenCalled();
  });

  it('hex 输入走共享输入样式（含 focus-visible 环）', () => {
    renderWithStore(<ColorField value="#ff0000" onValue={() => {}} />);
    const cls = screen.getByLabelText('颜色 hex 值').className;
    expect(cls).toContain('bg-[var(--control-bg)]');
    expect(cls).toContain('h-[var(--control-h)]');
    expect(cls).toContain('focus-visible:shadow-[0_0_0_2px_var(--focus-ring)]');
  });
});
