// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, act, screen } from '@testing-library/react';
import { Canvas } from './Canvas';
import { renderWithStore } from '../test/renderWithStore';
import { createEdge, createNode } from '../core/model/factories';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

/** 挂载画布并插入两节点（n2 hidden）+ 两条边（e1 可见端点；e2 一端 hidden） */
function setup() {
  const utils = renderWithStore(<Canvas />);
  const store = utils.store;
  act(() => {
    const s = store.getState();
    const pageId = s.state.meta.currentPageId;
    s.dispatch({
      steps: [
        { kind: 'insertNode', pageId, node: createNode('rect', 0, 0, 'n1') },
        { kind: 'insertNode', pageId, node: { ...createNode('rect', 300, 0, 'n2'), hidden: true } },
        { kind: 'insertNode', pageId, node: createNode('rect', 600, 0, 'n3') },
        { kind: 'insertEdge', pageId, edge: createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n3', anchor: 'left' }, 'e1') },
        { kind: 'insertEdge', pageId, edge: createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e2') },
      ],
      label: '插入',
    });
  });
  return utils;
}

describe('Canvas hidden 渲染排除（v4）', () => {
  it('hidden 节点不渲染（无 data-node-id DOM）；可见节点照常', () => {
    setup();
    const canvas = screen.getByTestId('canvas');
    expect(canvas.querySelector('[data-node-id="n1"]')).not.toBeNull();
    expect(canvas.querySelector('[data-node-id="n3"]')).not.toBeNull();
    expect(canvas.querySelector('[data-node-id="n2"]')).toBeNull();
  });

  it('任一端 hidden 的边连带不渲染；两端可见的边照常', () => {
    setup();
    const canvas = screen.getByTestId('canvas');
    expect(canvas.querySelector('[data-edge-id="e1"]')).not.toBeNull();
    expect(canvas.querySelector('[data-edge-id="e2"]')).toBeNull();
  });
});
