// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { NumberInput, ColorInput, SelectRow } from './controls';
import { useEditorStore } from '../../store/editorStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// NumberInput/ColorInput/SelectRow 的 transientProps 直接触碰真实 store 的 transient 段，用例间需复位
beforeEach(() => {
  useEditorStore.setState({ past: [], future: [], transient: null });
});

afterEach(() => {
  cleanup();
  useEditorStore.setState({ past: [], future: [], transient: null });
});

describe('NumberInput', () => {
  it('草稿态：键入 "-12." 回显草稿不被受控值回弹吞掉，合法部分乐观 onValue', () => {
    const onValue = vi.fn();
    render(<NumberInput value={100} onValue={onValue} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '-12.' } });
    expect(input.value).toBe('-12.'); // 草稿优先回显，小数点不丢
    expect(onValue).toHaveBeenCalledWith(-12); // 草稿可解析时乐观 dispatch
  });

  it('非法草稿 blur 后回滚为原值，全程不 onValue', () => {
    const onValue = vi.fn();
    render(<NumberInput value={100} onValue={onValue} />);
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
    render(<NumberInput value={100} onValue={onValue} />);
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
    render(<NumberInput value={100} onValue={onValue} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '42' } });
    fireEvent.blur(input);
    expect(onValue).toHaveBeenCalledWith(42);
  });
});

describe('ColorInput', () => {
  it('非法值回落 #ffffff', () => {
    const { container } = render(<ColorInput value="not-a-color" onValue={() => {}} />);
    const input = container.querySelector<HTMLInputElement>('input[type="color"]')!;
    expect(input.value).toBe('#ffffff');
  });

  it('合法 hex 原样透传，onChange 触发 onValue', () => {
    const onValue = vi.fn();
    const { container } = render(<ColorInput value="#ff0000" onValue={onValue} />);
    const input = container.querySelector<HTMLInputElement>('input[type="color"]')!;
    expect(input.value).toBe('#ff0000');
    fireEvent.change(input, { target: { value: '#00ff00' } });
    expect(onValue).toHaveBeenCalledWith('#00ff00');
  });
});

describe('SelectRow', () => {
  it('切换选项触发 onValue（新值）', () => {
    const onValue = vi.fn();
    render(
      <SelectRow
        value="a"
        options={[
          { value: 'a', label: '甲' },
          { value: 'b', label: '乙' },
        ]}
        onValue={onValue}
      />,
    );
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('a');
    fireEvent.change(select, { target: { value: 'b' } });
    expect(onValue).toHaveBeenCalledWith('b');
  });
});
