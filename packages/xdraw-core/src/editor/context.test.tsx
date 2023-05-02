// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { EditorProvider, useEditorStore, useEditorStoreApi } from './context';
import { createEditorStore } from '../store/editorStore';
import { renderWithStore } from '../test/renderWithStore';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

function providerValue(store: ReturnType<typeof createEditorStore>) {
  return { store, config: {}, theme: 'light' as const, portalContainer: null };
}

describe('editor context', () => {
  it('Provider 外调用 useEditorStore 抛错', () => {
    function Bare() {
      useEditorStore((s) => s.tool);
      return null;
    }
    // React 会把渲染期抛错打到 console.error；断言抛错本身即可，保持输出干净
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Bare />)).toThrow('AIDraw: missing EditorProvider');
    errSpy.mockRestore();
  });

  it('两个 Provider 各持 store，dispatch 互不影响', () => {
    const storeA = createEditorStore();
    const storeB = createEditorStore();
    function PastCount({ testid }: { testid: string }) {
      const count = useEditorStore((s) => s.past.length);
      return <span data-testid={testid}>{count}</span>;
    }
    render(
      <>
        <EditorProvider value={providerValue(storeA)}>
          <PastCount testid="past-a" />
        </EditorProvider>
        <EditorProvider value={providerValue(storeB)}>
          <PastCount testid="past-b" />
        </EditorProvider>
      </>,
    );
    act(() => {
      storeA.getState().dispatch({
        steps: [{ kind: 'setSelection', selection: { nodeIds: ['x'], edgeIds: [] } }],
        label: 't',
      });
    });
    expect(screen.getByTestId('past-a').textContent).toBe('1');
    expect(screen.getByTestId('past-b').textContent).toBe('0');
    expect(storeB.getState().past).toHaveLength(0);
  });

  it('selector 订阅随 dispatch 更新', () => {
    const store = createEditorStore();
    function Snap() {
      const snap = useEditorStore((s) => s.snapToGrid);
      return <span data-testid="snap">{String(snap)}</span>;
    }
    render(
      <EditorProvider value={providerValue(store)}>
        <Snap />
      </EditorProvider>,
    );
    expect(screen.getByTestId('snap').textContent).toBe('true');
    act(() => {
      store.getState().setSnapToGrid(false);
    });
    expect(screen.getByTestId('snap').textContent).toBe('false');
  });

  it('renderWithStore smoke：组件经 context 消费，断言走返回的 store', () => {
    function Toggle() {
      const api = useEditorStoreApi();
      const snap = useEditorStore((s) => s.snapToGrid);
      return (
        <button data-testid="toggle" onClick={() => api.getState().setSnapToGrid(!snap)}>
          {String(snap)}
        </button>
      );
    }
    const { store } = renderWithStore(<Toggle />);
    expect(store.getState().snapToGrid).toBe(true);
    act(() => {
      screen.getByTestId('toggle').click();
    });
    expect(store.getState().snapToGrid).toBe(false);
    expect(screen.getByTestId('toggle').textContent).toBe('false');
  });
});
