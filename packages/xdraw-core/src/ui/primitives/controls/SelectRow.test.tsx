// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { screen, fireEvent, cleanup } from '@testing-library/react';
import { SelectRow } from './SelectRow';
import { renderWithStore } from '../../../test/renderWithStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

const OPTIONS = [
  { value: 'a', label: '甲' },
  { value: 'b', label: '乙' },
] as const;

describe('SelectRow', () => {
  it('切换选项触发 onValue（新值）', () => {
    const onValue = vi.fn();
    renderWithStore(<SelectRow value="a" options={[...OPTIONS]} onValue={onValue} />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('a');
    fireEvent.change(select, { target: { value: 'b' } });
    expect(onValue).toHaveBeenCalledWith('b');
  });

  it('共享输入样式 + appearance-none + 自定义 chevron 箭头', () => {
    const { container } = renderWithStore(
      <SelectRow value="a" options={[...OPTIONS]} onValue={() => {}} />,
    );
    const select = screen.getByRole('combobox');
    expect(select.className).toContain('appearance-none');
    expect(select.className).toContain('bg-[var(--control-bg)]');
    expect(select.className).toContain('border-[var(--input-border)]');
    expect(select.className).toContain('h-[var(--control-h)]');
    // 自定义箭头：pointer-events-none 的 svg，currentColor 描边
    const chevron = container.querySelector('svg[aria-hidden="true"]')!;
    expect(chevron).not.toBeNull();
    expect(chevron.classList.contains('pointer-events-none')).toBe(true);
    expect(chevron.querySelector('path')!.getAttribute('stroke')).toBe('currentColor');
  });
});
