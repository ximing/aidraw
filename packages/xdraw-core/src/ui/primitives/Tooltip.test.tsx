// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { useMemo, useState } from 'react';
import { Tooltip } from './Tooltip';
import { EditorProvider } from '../../editor/context';
import { createEditorStore } from '../../store/editorStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** hover 触发器并走完 400ms 延迟（fake timers 需在本函数前未开启） */
function hoverAndWait(triggerTestId: string) {
  vi.useFakeTimers();
  fireEvent.mouseEnter(screen.getByTestId(triggerTestId));
  act(() => {
    vi.advanceTimersByTime(400);
  });
}

describe('Tooltip', () => {
  it('hover 400ms 后显示，mouseLeave 隐藏', () => {
    render(
      <Tooltip label="撤销">
        <button data-testid="trigger">x</button>
      </Tooltip>,
    );
    vi.useFakeTimers();
    fireEvent.mouseEnter(screen.getByTestId('trigger'));
    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('tooltip').textContent).toBe('撤销');
    fireEvent.mouseLeave(screen.getByTestId('trigger'));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('Provider 内渲染时 portal 进容器（浮层不逃逸到宿主 body）', () => {
    function Harness() {
      const store = useMemo(() => createEditorStore(), []);
      const [root, setRoot] = useState<HTMLDivElement | null>(null);
      return (
        <div ref={setRoot} data-testid="editor-root">
          {root && (
            <EditorProvider value={{ store, config: {}, theme: 'light', portalContainer: root }}>
              <Tooltip label="提示">
                <button data-testid="trigger">x</button>
              </Tooltip>
            </EditorProvider>
          )}
        </div>
      );
    }
    render(<Harness />);
    hoverAndWait('trigger');
    const root = screen.getByTestId('editor-root');
    expect(root.querySelector('[role=tooltip]')).not.toBeNull();
    expect(screen.getByRole('tooltip').textContent).toBe('提示');
  });

  it('Provider 外 fallback portal 到 document.body', () => {
    const { container } = render(
      <Tooltip label="提示">
        <button data-testid="trigger">x</button>
      </Tooltip>,
    );
    hoverAndWait('trigger');
    expect(screen.getByRole('tooltip')).not.toBeNull();
    // portal 落在 RTL 容器之外的 body 上
    expect(container.querySelector('[role=tooltip]')).toBeNull();
  });
});
