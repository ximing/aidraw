// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { EdgeView } from './EdgeView';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';
import { EditorProvider } from '../editor/context';
import { createEdge, createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { Edge, EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function seedState(): { state: EditorState; edge: Edge } {
  const page = createPage('P1', 'p1');
  const a = createNode('rect', 0, 0, 'a');
  const b = createNode('rect', 300, 0, 'b');
  page.nodes = { a, b };
  page.nodeOrder = ['a', 'b'];
  const edge = createEdge({ nodeId: 'a', anchor: 'right' }, { nodeId: 'b', anchor: 'left' }, 'e1');
  edge.label = '标签';
  page.edges = { e1: edge };
  page.edgeOrder = ['e1'];
  const state: EditorState = {
    doc: { version: DOC_VERSION, name: 'test', pages: [page] },
    selection: { nodeIds: [], edgeIds: [] },
    meta: { currentPageId: 'p1' },
  };
  return { state, edge };
}

let container: HTMLDivElement;
let root: Root;
let store: EditorStoreApi;

// createRoot 直渲，Provider 手动包裹；store 每用例新实例
beforeEach(() => {
  const { state } = seedState();
  store = createEditorStore();
  store.setState({ state });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('EdgeView 标签衬底', () => {
  it('标签 halo 描边跟随画布背景变量（暗色主题下不可见白衬底）', () => {
    const { edge } = seedState();
    act(() => {
      root.render(
        <EditorProvider value={{ store, config: {}, theme: 'light', portalContainer: null }}>
          <svg>
            <EdgeView edge={edge} />
          </svg>
        </EditorProvider>,
      );
    });
    const label = container.querySelector('text');
    expect(label).not.toBeNull();
    expect(label!.getAttribute('stroke')).toBe('var(--canvas-bg)');
  });
});
