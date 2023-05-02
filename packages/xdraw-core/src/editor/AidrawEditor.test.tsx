// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { AidrawEditor, type AidrawEditorProps } from './AidrawEditor';
import type { AidrawHandle } from './handle';
import { createNode } from '../core/model/factories';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);
// fake timers 统一恢复：用例内 useFakeTimers 后无需各自 useRealTimers
afterEach(() => {
  vi.useRealTimers();
});

function renderEditor(props: AidrawEditorProps = {}) {
  let handle: AidrawHandle | null = null;
  const utils = render(
    <AidrawEditor
      {...props}
      onReady={(h) => {
        handle = h;
        props.onReady?.(h);
      }}
    />,
  );
  return { ...utils, getHandle: () => handle as unknown as AidrawHandle };
}

describe('AidrawEditor', () => {
  it('onReady 在 mount 后交付 handle（getState 可读 EditorState）', () => {
    const { getHandle } = renderEditor();
    expect(getHandle().getState().doc.pages.length).toBeGreaterThan(0);
  });

  it('onChange：dispatch 后以 (state, {label}) 触发', () => {
    const onChange = vi.fn();
    const { getHandle } = renderEditor({ onChange });
    act(() => {
      const h = getHandle();
      h.dispatch({
        steps: [{ kind: 'insertNode', pageId: h.getState().meta.currentPageId, node: createNode('rect', 0, 0, 'n1') }],
        label: '插入矩形',
      });
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    const [state, info] = onChange.mock.calls[0] as [EditorState, { label?: string }];
    expect(state.doc.pages[0].nodeOrder).toContain('n1');
    expect(info.label).toBe('插入矩形');
  });

  it('onChange：视口变化不触发', () => {
    const onChange = vi.fn();
    renderEditor({ onChange });
    // 经 UI 改视口（zoom-in 走 setViewport）：doc 引用不变 → onChange 不触发
    fireEvent.click(screen.getByTestId('zoom-in'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('theme prop 受控：根 div 挂 xdraw-root(.dark)，prop 变化即跟随', () => {
    const { container, rerender } = render(
      <AidrawEditor theme="dark" />,
    );
    const root = container.firstElementChild!;
    expect(root.className).toContain('xdraw-root');
    expect(root.className).toContain('dark');
    rerender(<AidrawEditor theme="light" />);
    expect(root.className).toContain('xdraw-root');
    expect(root.className).not.toContain('dark');
  });

  it('根 div 浅色态 className 为 xdraw-root + 布局类（无 dark）', () => {
    const { container } = render(<AidrawEditor />);
    const root = container.firstElementChild!;
    expect(root.className).toBe('xdraw-root flex h-full w-full overflow-hidden');
  });

  it('theme 缺省为 light；主题按钮经 config.onThemeChange 内部切换并透传', () => {
    const onThemeChange = vi.fn();
    const { container } = renderEditor({ onThemeChange });
    const root = container.firstElementChild!;
    expect(root.className).not.toContain('dark');
    fireEvent.click(screen.getByTestId('theme-toggle'));
    expect(onThemeChange).toHaveBeenCalledWith('dark');
    expect(root.className).toContain('dark');
  });

  it('无 onOpenDocuments 时文档名按钮不渲染；有则点击触发回调', () => {
    const { unmount } = renderEditor();
    expect(screen.queryByTestId('doc-name-button')).toBeNull();
    unmount();
    const onOpenDocuments = vi.fn();
    renderEditor({ onOpenDocuments });
    fireEvent.click(screen.getByTestId('doc-name-button'));
    expect(onOpenDocuments).toHaveBeenCalledTimes(1);
  });

  it('浮层 portal 进编辑器根：tooltip 渲染在根 div 内而非 document.body', () => {
    vi.useFakeTimers();
    const { container } = renderEditor();
    fireEvent.mouseEnter(screen.getByTestId('rail-select'));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    const root = container.firstElementChild!;
    expect(root.querySelector('[role=tooltip]')).not.toBeNull();
  });
});
