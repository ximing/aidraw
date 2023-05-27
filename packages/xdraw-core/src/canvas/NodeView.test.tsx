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

describe('NodeText 行距与列表前缀', () => {
  const textNode = (attrs: Partial<ShapeNode>): ShapeNode => ({
    ...createNode('text', 10, 10, 'n1'),
    text: '甲\n乙\n丙',
    ...attrs,
  });

  it('bullet：每行渲染 • 前缀（渲染态，不进 node.text）', () => {
    renderNode(textNode({ listType: 'bullet' }));
    const prefixes = container.querySelectorAll('[data-list-prefix]');
    expect(prefixes).toHaveLength(3);
    expect(prefixes[0]!.textContent).toBe('• ');
    // 全文仍只含原始三行文本（前缀与内容同 tspan 树但 node.text 不变）
    expect(container.textContent).toContain('甲');
  });

  it('number：前缀按行号 1. 2. 3.', () => {
    renderNode(textNode({ listType: 'number' }));
    const prefixes = Array.from(container.querySelectorAll('[data-list-prefix]')).map((t) => t.textContent);
    expect(prefixes).toEqual(['1. ', '2. ', '3. ']);
  });

  it('none：无前缀 tspan（与旧渲染逐字一致）', () => {
    renderNode(textNode({}));
    expect(container.querySelectorAll('[data-list-prefix]')).toHaveLength(0);
  });

  it('行高 2.0：后续行 dy 为 fontSize*2', () => {
    renderNode(textNode({ lineHeight: 2, fontSize: 10 }));
    const tspans = container.querySelectorAll('text > tspan[x]');
    // 第 2、3 行的行首 tspan dy = 20
    const dys = Array.from(tspans).map((t) => t.getAttribute('dy'));
    expect(dys).toContain('20');
    expect(dys).not.toContain('12');
  });
});
