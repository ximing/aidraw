// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { AidrawEditor, type AidrawEditorProps } from './AidrawEditor';
import type { AidrawHandle } from './handle';
import { createNode } from '../core/model/factories';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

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
    const { getHandle } = renderEditor({ onChange });
    act(() => {
      getHandle().api.getState().setViewport({ x: 10, y: 20, zoom: 2 });
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('theme prop 受控：根 div 挂 .dark，prop 变化即跟随', () => {
    const { container, rerender } = render(
      <AidrawEditor theme="dark" />,
    );
    const root = container.firstElementChild!;
    expect(root.className).toContain('dark');
    rerender(<AidrawEditor theme="light" />);
    expect(root.className).not.toContain('dark');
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
});
