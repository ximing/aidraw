// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { StyleToolbar, type StyleToolbarProps } from './StyleToolbar';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

function renderToolbar(overrides: Partial<StyleToolbarProps> = {}) {
  const props: StyleToolbarProps = {
    left: 0,
    top: 0,
    uniform: { fontSize: 14 },
    fallbackFontSize: 14,
    textAlign: 'left',
    onPatch: vi.fn(),
    onAlign: vi.fn(),
    ...overrides,
  };
  render(<StyleToolbar {...props} />);
  return props;
}

describe('StyleToolbar 图标按钮（v0.6 M4）', () => {
  it('B/I/左/中/右 均为 IconButton（sm 档 + lucide 图标 + aria-pressed）', () => {
    renderToolbar({ textAlign: 'center' });
    const bold = screen.getByTestId('style-bold');
    expect(bold.getAttribute('aria-label')).toBe('加粗');
    expect(bold.getAttribute('aria-pressed')).toBe('false');
    expect(bold.className).toContain('w-6');
    expect(bold.querySelector('svg.lucide-bold')).not.toBeNull();
    expect(screen.getByTestId('style-italic').querySelector('svg.lucide-italic')).not.toBeNull();
    expect(screen.getByTestId('style-align-left').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('style-align-center').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('style-align-right')).not.toBeNull();
  });

  it('点击图标按钮触发 onPatch/onAlign', () => {
    const { onPatch, onAlign } = renderToolbar();
    fireEvent.click(screen.getByTestId('style-bold'));
    expect(onPatch).toHaveBeenCalledWith({ bold: true });
    fireEvent.click(screen.getByTestId('style-align-right'));
    expect(onAlign).toHaveBeenCalledWith('right');
  });

  it('字号输入框带 M2 共享输入表面类（inputSurfaceClass）', () => {
    renderToolbar();
    const input = screen.getByTestId('style-fontsize');
    expect(input.className).toContain('bg-[var(--control-bg)]');
    expect(input.className).toContain('focus-visible:border-[var(--accent)]');
  });
});

describe('StyleToolbar 字号输入', () => {
  it('Escape 回滚草稿并 blur：不提交，回显恢复原值', () => {
    const { onPatch } = renderToolbar();
    const input = screen.getByTestId('style-fontsize') as HTMLInputElement;
    input.focus();
    expect(input.value).toBe('14');

    // 输入非法值（低于下限）：onChange 不派发 patch，仅留草稿
    fireEvent.change(input, { target: { value: '5' } });
    expect(input.value).toBe('5');
    expect(onPatch).not.toHaveBeenCalled();

    // Escape：丢弃草稿（不提交）并退出输入框
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onPatch).not.toHaveBeenCalled();
    expect(input.value).toBe('14');
    expect(document.activeElement).not.toBe(input);
  });
});
