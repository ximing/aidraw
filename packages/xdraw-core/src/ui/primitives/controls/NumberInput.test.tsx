// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { screen, fireEvent, cleanup } from '@testing-library/react';
import { NumberInput } from './NumberInput';
import { renderWithStore } from '../../../test/renderWithStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// transient 段经 context 触碰所在 Provider 的 store；renderWithStore 每用例新实例，无需复位
afterEach(cleanup);

describe('NumberInput', () => {
  it('草稿态：键入 "-12." 回显草稿不被受控值回弹吞掉，合法部分乐观 onValue', () => {
    const onValue = vi.fn();
    renderWithStore(<NumberInput value={100} onValue={onValue} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '-12.' } });
    expect(input.value).toBe('-12.'); // 草稿优先回显，小数点不丢
    expect(onValue).toHaveBeenCalledWith(-12); // 草稿可解析时乐观 dispatch
  });

  it('非法草稿 blur 后回滚为原值，全程不 onValue', () => {
    const onValue = vi.fn();
    renderWithStore(<NumberInput value={100} onValue={onValue} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(onValue).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input.value).toBe('100');
    expect(onValue).not.toHaveBeenCalled();
  });

  it('有限数守卫：Infinity / 1e999 / -Infinity 均被拒绝', () => {
    const onValue = vi.fn();
    renderWithStore(<NumberInput value={100} onValue={onValue} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    for (const s of ['Infinity', '1e999', '-Infinity']) {
      fireEvent.change(input, { target: { value: s } });
    }
    expect(onValue).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(input.value).toBe('100');
  });

  it('合法提交：blur 时与现值不同才 onValue', () => {
    const onValue = vi.fn();
    renderWithStore(<NumberInput value={100} onValue={onValue} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '42' } });
    fireEvent.blur(input);
    expect(onValue).toHaveBeenCalledWith(42);
  });

  it('共享输入样式：control 底/描边/固定高/focus-visible 环 token 类齐备', () => {
    renderWithStore(<NumberInput value={1} onValue={() => {}} />);
    const cls = screen.getByRole('textbox').className;
    expect(cls).toContain('bg-control');
    expect(cls).toContain('border-line-strong');
    expect(cls).toContain('h-control-m');
    expect(cls).toContain('rounded-s');
    expect(cls).toContain('hover:border-line-hover');
    expect(cls).toContain('focus-visible:shadow-focus');
    expect(cls).toContain('outline-none');
  });

  it('数字 tabular：输入框带 tabular-nums（v0.8 §2 tnum）', () => {
    renderWithStore(<NumberInput value={1} onValue={() => {}} />);
    expect(screen.getByRole('textbox').className).toContain('tabular-nums');
  });
});
