import { describe, it, expect } from 'vitest';
import {
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  handleDoubleClick,
  type MachineContext,
  type PointerEvt,
  type ToolState,
} from '../machine';
import { createNode, createPage } from '../../core/model/factories';
import { DOC_VERSION } from '../../core/model/migrate';
import type { EditorState, Selection, ShapeNode } from '../../core/model/types';

const pid = 'p1';
const connector: ToolState = { name: 'connector' };

function makeState(nodes: ShapeNode[], selection: Selection = { nodeIds: [], edgeIds: [] }): EditorState {
  const page = createPage('P1', pid);
  for (const n of nodes) {
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
  }
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection, meta: { currentPageId: pid } };
}

function ctxWith(state: EditorState, tool: ToolState = connector): MachineContext {
  return { state, tool };
}

function evt(x: number, y: number, target: PointerEvt['target']): PointerEvt {
  return { world: { x, y }, shiftKey: false, target };
}

// n1 在 (0,0,120,80)，n2 在 (200,0,120,80)
function twoNodes() {
  return makeState([createNode('rect', 0, 0, 'n1'), createNode('rect', 200, 0, 'n2')]);
}

describe('连线工具（connector 持久模式）', () => {
  it('命中节点本体：snapToBorder 浮动端点发起 connecting，带 returnTo=connector', () => {
    // (60, 5) 靠近 n1 顶边中点 → anchor top, float {fx:0.5, fy:0}
    const r = handlePointerDown(ctxWith(twoNodes()), evt(60, 5, { kind: 'node', id: 'n1' }));
    expect(r.tool).toMatchObject({
      name: 'connecting',
      sourceNodeId: 'n1',
      sourceAnchor: 'top',
      returnTo: 'connector',
    });
    const float = (r.tool as { sourceFloat?: { fx: number; fy: number } }).sourceFloat;
    expect(float).toBeDefined();
    expect(float!.fx).toBeCloseTo(0.5);
  });

  it('命中锚点：固定锚点发起，带 returnTo=connector', () => {
    const r = handlePointerDown(ctxWith(twoNodes()), evt(60, 0, { kind: 'anchor', nodeId: 'n1', anchor: 'top' }));
    expect(r.tool).toMatchObject({ name: 'connecting', sourceNodeId: 'n1', sourceAnchor: 'top', returnTo: 'connector' });
  });

  it('命中画布/空白：保持 connector，不触发 marquee', () => {
    const r = handlePointerDown(ctxWith(twoNodes()), evt(500, 400, { kind: 'canvas' }));
    expect(r.tool?.name).not.toBe('marquee');
    expect(r.transactions).toBeUndefined();
  });

  it('本体→本体拖完整连线：边带浮动端点，完成后回 connector', () => {
    const state = twoNodes();
    const down = handlePointerDown(ctxWith(state), evt(60, 5, { kind: 'node', id: 'n1' }));
    handlePointerMove(ctxWith(state, down.tool!), evt(260, 40, { kind: 'node', id: 'n2' }));
    const up = handlePointerUp(ctxWith(state, down.tool!), evt(260, 40, { kind: 'node', id: 'n2' }));
    expect(up.tool).toEqual({ name: 'connector' });
    const tr = up.transactions![0];
    const edge = tr.steps[0].kind === 'insertEdge' ? tr.steps[0].edge : undefined;
    expect(edge).toBeDefined();
    // 源端：浮动端点（fx/fy 齐全）
    expect(edge!.source.nodeId).toBe('n1');
    expect(edge!.source.fx).toBeCloseTo(0.5);
    // 目标端：snapToBorder 浮动端点（(260,40) 在 n2 左缘 → anchor left, fx=0）
    expect(edge!.target.nodeId).toBe('n2');
    expect(edge!.target.anchor).toBe('left');
  });

  it('落空取消：回 connector 而非 idle，不产事务', () => {
    const state = twoNodes();
    const down = handlePointerDown(ctxWith(state), evt(60, 5, { kind: 'node', id: 'n1' }));
    const up = handlePointerUp(ctxWith(state, down.tool!), evt(500, 400, { kind: 'canvas' }));
    expect(up.tool).toEqual({ name: 'connector' });
    expect(up.transactions).toBeUndefined();
  });

  it('落到源节点自身：取消并回 connector', () => {
    const state = twoNodes();
    const down = handlePointerDown(ctxWith(state), evt(60, 5, { kind: 'node', id: 'n1' }));
    const up = handlePointerUp(ctxWith(state, down.tool!), evt(60, 40, { kind: 'node', id: 'n1' }));
    expect(up.tool).toEqual({ name: 'connector' });
    expect(up.transactions).toBeUndefined();
  });

  it('connector 态 move/up 无手势时为 no-op', () => {
    const state = twoNodes();
    expect(handlePointerMove(ctxWith(state), evt(5, 5, { kind: 'canvas' }))).toEqual({});
    expect(handlePointerUp(ctxWith(state), evt(5, 5, { kind: 'canvas' }))).toEqual({});
  });

  it('connector 态双击不进入文本编辑', () => {
    const state = twoNodes();
    const r = handleDoubleClick(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r).toEqual({});
  });

  it('锚点发起的旧路径（无 returnTo）完成后仍回 idle', () => {
    const state = twoNodes();
    const down = handlePointerDown(ctxWith(state, { name: 'idle' }), evt(60, 0, { kind: 'anchor', nodeId: 'n1', anchor: 'top' }));
    expect(down.tool!.name).toBe('connecting');
    const up = handlePointerUp(ctxWith(state, down.tool!), evt(260, 0, { kind: 'anchor', nodeId: 'n2', anchor: 'top' }));
    expect(up.tool).toEqual({ name: 'idle' });
  });
});
