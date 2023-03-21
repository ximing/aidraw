import { describe, it, expect } from 'vitest';
import {
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  type MachineContext,
  type PointerEvt,
  type ToolState,
} from '../machine';
import { createNode, createPage } from '../../core/model/factories';
import { DOC_VERSION } from '../../core/model/migrate';
import type { EditorState, ShapeNode } from '../../core/model/types';
import type { Viewport } from '../../store/viewport';

const pid = 'p1';
const idle: ToolState = { name: 'idle' };
const vp0: Viewport = { x: 10, y: 20, zoom: 2 };

function makeState(nodes: ShapeNode[]): EditorState {
  const page = createPage('P1', pid);
  for (const n of nodes) {
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
  }
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection: { nodeIds: [], edgeIds: [] }, meta: { currentPageId: pid } };
}

function ctxWith(
  state: EditorState,
  tool: ToolState = idle,
  spaceDown = true,
  viewport: Viewport = vp0,
): MachineContext {
  return { state, tool, spaceDown, viewport };
}

function evt(x: number, y: number, target: PointerEvt['target']): PointerEvt {
  return { world: { x, y }, shiftKey: false, target };
}

describe('空格抓手：down', () => {
  it('Space 按住时 machine down node 不产生选中(抓手吞事件)', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.tool).toEqual({ name: 'panning', startWorld: { x: 5, y: 5 }, startViewport: vp0 });
    expect(r.transactions).toBeUndefined();
    expect(r.setEditing).toBeNull();
  });

  it('Space 按住时 down 任意目标（canvas/handle/anchor/edge）都进入 panning', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const targets: PointerEvt['target'][] = [
      { kind: 'canvas' },
      { kind: 'handle', handle: 'se' },
      { kind: 'anchor', nodeId: 'n1', anchor: 'right' },
      { kind: 'edge', id: 'e1' },
    ];
    for (const target of targets) {
      const r = handlePointerDown(ctxWith(state), evt(1, 2, target));
      expect(r.tool).toEqual({ name: 'panning', startWorld: { x: 1, y: 2 }, startViewport: vp0 });
      expect(r.transactions).toBeUndefined();
    }
  });

  it('Space 按住时 stylePick 激活态也被抓手吞掉', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const brush: ToolState = { name: 'stylePick', style: { fill: '#f00' } };
    const r = handlePointerDown(ctxWith(state, brush), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.tool).toEqual({ name: 'panning', startWorld: { x: 5, y: 5 }, startViewport: vp0 });
    expect(r.transactions).toBeUndefined();
  });

  it('未按 Space 时 down 节点走正常选中（回归）', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerDown(ctxWith(state, idle, false), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.tool).toEqual({ name: 'maybeMove', startWorld: { x: 5, y: 5 } });
  });
});

describe('空格抓手：move/up', () => {
  const panning: ToolState = { name: 'panning', startWorld: { x: 5, y: 5 }, startViewport: vp0 };

  it('panning move 无事务，按 (startWorld - 当前世界点) 增量平移 viewport', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    // viewport 仍为 startViewport，指针到 world(8,9) → 屏幕位移 (3,4) 世界单位
    const r = handlePointerMove(ctxWith(state, panning), evt(8, 9, { kind: 'canvas' }));
    expect(r.transactions).toBeUndefined();
    expect(r.setViewport).toEqual({ x: 7, y: 16, zoom: 2 });
  });

  it('panning move 链式更新稳定：抓取点已在光标下时 viewport 不再变化', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const vp1: Viewport = { x: 7, y: 16, zoom: 2 };
    // viewport 已更新为 vp1 后，同一屏幕点的 world 回到 startWorld → 增量 0
    const r = handlePointerMove(ctxWith(state, panning, true, vp1), evt(5, 5, { kind: 'canvas' }));
    expect(r.setViewport).toEqual(vp1);
  });

  it('panning move 保留当前 zoom', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerMove(ctxWith(state, panning), evt(6, 7, { kind: 'canvas' }));
    expect(r.setViewport?.zoom).toBe(2);
  });

  it('panning up → idle，无事务', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerUp(ctxWith(state, panning), evt(8, 9, { kind: 'canvas' }));
    expect(r.tool).toEqual({ name: 'idle' });
    expect(r.transactions).toBeUndefined();
  });
});
