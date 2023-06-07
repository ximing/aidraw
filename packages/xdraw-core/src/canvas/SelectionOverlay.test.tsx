// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SelectionOverlay } from './SelectionOverlay';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';
import { EditorProvider } from '../editor/context';
import { createNode } from '../core/model/factories';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let store: EditorStoreApi;

// createRoot 直渲，Provider 手动包裹；store 每用例新实例
beforeEach(() => {
  store = createEditorStore();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** 插入一个选中节点并渲染选区浮层 */
function renderOverlay(nodeAttrs: Record<string, unknown> = {}) {
  const s = store.getState();
  s.dispatch({
    steps: [
      { kind: 'insertNode', pageId: s.state.meta.currentPageId, node: { ...createNode('rect', 10, 20, 'n1'), ...nodeAttrs } },
      { kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } },
    ],
    addToHistory: false,
  });
  act(() => {
    root.render(
      <EditorProvider value={{ store, config: {}, theme: 'light', portalContainer: null }}>
        <svg>
          <SelectionOverlay />
        </svg>
      </EditorProvider>,
    );
  });
}

describe('SelectionOverlay resize handle 与锚点层叠', () => {
  it('常规态渲染 8 个 resize handle + rotate handle', () => {
    renderOverlay();
    expect(container.querySelectorAll('[data-handle]').length).toBe(8);
    expect(container.querySelector('[data-rotate-handle]')).not.toBeNull();
  });

  it('connecting 期间隐藏全部 handle（避免遮住同位锚点抢连线吸附命中）', () => {
    renderOverlay();
    act(() => {
      store.setState({
        tool: { name: 'connecting', sourceNodeId: 'n1', sourceAnchor: 'right', currentWorld: { x: 0, y: 0 } },
      });
    });
    expect(container.querySelectorAll('[data-handle]').length).toBe(0);
    expect(container.querySelector('[data-rotate-handle]')).toBeNull();
  });

  it('reconnecting 期间同样隐藏全部 handle', () => {
    renderOverlay();
    act(() => {
      store.setState({
        tool: { name: 'reconnecting', edgeId: 'e1', end: 'target', currentWorld: { x: 0, y: 0 } },
      });
    });
    expect(container.querySelectorAll('[data-handle]').length).toBe(0);
  });

  it('锁定节点：隐藏全部 handle 与 rotate，渲染锁定徽标', () => {
    renderOverlay({ locked: true });
    expect(container.querySelectorAll('[data-handle]').length).toBe(0);
    expect(container.querySelector('[data-rotate-handle]')).toBeNull();
    expect(container.querySelector('[data-testid="lock-badge"]')).not.toBeNull();
  });

  it('未锁定节点无锁定徽标', () => {
    renderOverlay();
    expect(container.querySelector('[data-testid="lock-badge"]')).toBeNull();
  });

  it('全部手柄挂 xdraw-handle 类（index.css：hover 放大 1.25x，fill-box 原点与 zoom 解耦）', () => {
    renderOverlay();
    const handles = container.querySelectorAll('[data-handle]');
    expect(handles.length).toBe(8);
    handles.forEach((h) => expect(h.getAttribute('class')).toContain('xdraw-handle'));
    expect(container.querySelector('[data-rotate-handle]')!.getAttribute('class')).toContain('xdraw-handle');
  });
});
