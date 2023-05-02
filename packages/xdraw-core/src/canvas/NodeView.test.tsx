// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { NodeView } from './NodeView';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';
import { EditorProvider } from '../editor/context';
import { createNode } from '../core/model/factories';
import type { ShapeNode } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let store: EditorStoreApi;

// createRoot 直渲，Provider 手动包裹；store 每用例新实例（editingId/viewport 均为工厂默认值）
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

function renderNode(node: ShapeNode) {
  act(() => {
    root.render(
      <EditorProvider value={{ store, config: {}, theme: 'light', portalContainer: null }}>
        <svg>
          <NodeView node={node} />
        </svg>
      </EditorProvider>,
    );
  });
}

describe('NodeView 未注册 shape type', () => {
  it('渲染占位 fallback 而不抛错', () => {
    const node: ShapeNode = { ...createNode('rect', 10, 20, 'n1'), type: 'ghost-shape' };
    expect(() => renderNode(node)).not.toThrow();
    const fallback = container.querySelector('[data-shape-fallback]');
    expect(fallback).not.toBeNull();
    // 保留 data-node-id 命中，坏节点仍可选中后删除（逃生口）
    expect(fallback!.querySelector('[data-node-id="n1"]')).not.toBeNull();
  });

  it('fallback 为虚线矩形并带「?」占位文本', () => {
    const node: ShapeNode = { ...createNode('rect', 10, 20, 'n1'), type: 'ghost-shape' };
    renderNode(node);
    const rect = container.querySelector('[data-shape-fallback] rect');
    expect(rect).not.toBeNull();
    expect(rect!.getAttribute('stroke-dasharray')).toBeTruthy();
    expect(container.textContent).toContain('?');
  });

  it('未注册 type 的节点文本仍正常渲染', () => {
    const node: ShapeNode = { ...createNode('rect', 10, 20, 'n1'), type: 'ghost-shape', text: 'hi' };
    renderNode(node);
    expect(container.textContent).toContain('hi');
  });

  it('已注册 type 正常渲染形状，无 fallback', () => {
    renderNode(createNode('rect', 10, 20, 'n1'));
    expect(container.querySelector('rect[data-node-id="n1"]')).not.toBeNull();
    expect(container.querySelector('[data-shape-fallback]')).toBeNull();
  });
});
