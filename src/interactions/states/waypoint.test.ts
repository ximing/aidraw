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
import { applyTransaction } from '../../core/state/transaction';
import { createEdge, createNode, createPage } from '../../core/model/factories';
import { DOC_VERSION } from '../../core/model/migrate';
import type { Edge, EditorState, ShapeNode } from '../../core/model/types';

const pid = 'p1';
const idle: ToolState = { name: 'idle' };

function makeState(nodes: ShapeNode[], edges: Edge[] = []): EditorState {
  const page = createPage('P1', pid);
  for (const n of nodes) {
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
  }
  for (const e of edges) {
    page.edges[e.id] = e;
    page.edgeOrder.push(e.id);
  }
  return {
    doc: { version: DOC_VERSION, name: 'test', pages: [page] },
    selection: { nodeIds: [], edgeIds: [] },
    meta: { currentPageId: pid },
  };
}

function ctxWith(state: EditorState, tool: ToolState = idle): MachineContext {
  return { state, tool };
}

function evt(x: number, y: number, target: PointerEvt['target']): PointerEvt {
  return { world: { x, y }, shiftKey: false, target };
}

/** 两节点 + 一条 n1.right → n2.left 的边 */
function twoNodeEdge(waypoints: { x: number; y: number }[] = []): EditorState {
  const n1 = createNode('rect', 0, 0, 'n1');
  const n2 = createNode('rect', 400, 300, 'n2');
  const e1: Edge = {
    ...createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1'),
    waypoints,
  };
  return makeState([n1, n2], [e1]);
}

describe('waypoint 拖拽', () => {
  it('down edgeMid → move → up：插入 waypoint 并更新坐标，transient 包裹单条历史', () => {
    const state = twoNodeEdge();
    const ctx = ctxWith(state);
    // segIndex 1 超出空 waypoints 的插入范围 → 夹到 0（真实 overlay 只会发 0..waypoints.length）
    const down = handlePointerDown(ctx, evt(250, 50, { kind: 'edgeMid', edgeId: 'e1', index: 1 }));
    expect(down.tool).toEqual({ name: 'dragWaypoint', edgeId: 'e1', index: 0, originals: [] });
    expect(down.beginTransient).toBe('移动路径点');
    expect(down.setEditing).toBeNull();
    expect(down.transactions![0].steps).toEqual([
      { kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { waypoints: [{ x: 250, y: 50 }] } },
    ]);
    // store.applyMachineResult 会在下一事件前应用事务：这里模拟保持 state 为最新
    const state2 = applyTransaction(state, down.transactions![0]).state;
    const move = handlePointerMove({ state: state2, tool: down.tool! }, evt(260, 60, { kind: 'canvas' }));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { waypoints: [{ x: 260, y: 60 }] } },
    ]);
    // 拖拽期间的 move 不再重复 beginTransient（已处于 transient 中）
    expect(move.beginTransient).toBeUndefined();
    const up = handlePointerUp({ state: state2, tool: down.tool! }, evt(260, 60, { kind: 'canvas' }));
    expect(up.endTransient).toBe(true);
    expect(up.tool).toEqual(idle);
    // up 之后 tool 已回 idle：再 move 无任何输出
    expect(handlePointerMove(ctxWith(state2), evt(300, 100, { kind: 'canvas' }))).toEqual({});
  });

  it('down waypoint → move：仅更新对应 index 坐标', () => {
    const p0 = { x: 200, y: 50 };
    const p1 = { x: 300, y: 200 };
    const state = twoNodeEdge([p0, p1]);
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(p1.x, p1.y, { kind: 'waypoint', edgeId: 'e1', index: 1 }));
    expect(down.tool).toEqual({ name: 'dragWaypoint', edgeId: 'e1', index: 1, originals: [p0, p1] });
    expect(down.beginTransient).toBe('移动路径点');
    // 拖现有 waypoint 不插入：down 不产事务
    expect(down.transactions).toBeUndefined();
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(320, 240, { kind: 'canvas' }));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { waypoints: [p0, { x: 320, y: 240 }] } },
    ]);
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(320, 240, { kind: 'canvas' }));
    expect(up).toEqual({ tool: idle, endTransient: true });
  });

  it('双击 waypoint：删除该点（waypoints 移除 index，label 删除路径点）', () => {
    const p0 = { x: 200, y: 50 };
    const p1 = { x: 300, y: 200 };
    const state = twoNodeEdge([p0, p1]);
    const r = handleDoubleClick(ctxWith(state), evt(p0.x, p0.y, { kind: 'waypoint', edgeId: 'e1', index: 0 }));
    expect(r.transactions).toEqual([
      { steps: [{ kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { waypoints: [p1] } }], label: '删除路径点' },
    ]);
    expect(r.setEditing).toBeUndefined();
  });

  it('down 在缺失边的 waypoint/edgeMid 上：不崩溃，仅结束编辑态', () => {
    const empty = makeState([createNode('rect', 0, 0, 'n1')]);
    expect(handlePointerDown(ctxWith(empty), evt(0, 0, { kind: 'waypoint', edgeId: 'nope', index: 0 }))).toEqual({
      setEditing: null,
    });
    expect(handlePointerDown(ctxWith(empty), evt(0, 0, { kind: 'edgeMid', edgeId: 'nope', index: 0 }))).toEqual({
      setEditing: null,
    });
  });

  it('双击缺失边的 waypoint → 无操作', () => {
    const state = twoNodeEdge();
    expect(handleDoubleClick(ctxWith(state), evt(0, 0, { kind: 'waypoint', edgeId: 'nope', index: 0 }))).toEqual({});
  });

  it('拖拽中边被删：move 无操作不崩溃', () => {
    const empty = makeState([]);
    const tool: ToolState = { name: 'dragWaypoint', edgeId: 'e1', index: 0, originals: [] };
    expect(handlePointerMove({ state: empty, tool }, evt(5, 5, { kind: 'canvas' }))).toEqual({});
  });
});

describe('边端点重连', () => {
  it('拖 target 端点到 C 的 left 锚点 → updateEdge target 更新', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 400, 300, 'n2');
    const nc = createNode('rect', 400, 0, 'c');
    const e1 = createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1');
    const state = makeState([n1, n2, nc], [e1]);
    // down { kind:'edgeEndpoint', edgeId:'e1', end:'target' } → tool.reconnecting
    const down = handlePointerDown(ctxWith(state), evt(400, 340, { kind: 'edgeEndpoint', edgeId: 'e1', end: 'target' }));
    expect(down.tool).toEqual({
      name: 'reconnecting',
      edgeId: 'e1',
      end: 'target',
      currentWorld: { x: 400, y: 340 },
    });
    expect(down.setEditing).toBeNull();
    expect(down.transactions).toBeUndefined();
    // move 只更新 currentWorld，不产事务
    const move = handlePointerMove({ state, tool: down.tool! }, evt(410, 40, { kind: 'canvas' }));
    expect(move.tool).toEqual({
      name: 'reconnecting',
      edgeId: 'e1',
      end: 'target',
      currentWorld: { x: 410, y: 40 },
    });
    expect(move.transactions).toBeUndefined();
    // up 落在 { kind:'anchor', nodeId:'c', anchor:'left' } → updateEdge target, label '重连'
    const up = handlePointerUp({ state, tool: move.tool! }, evt(400, 40, { kind: 'anchor', nodeId: 'c', anchor: 'left' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toEqual([
      {
        steps: [{ kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { target: { nodeId: 'c', anchor: 'left' } } }],
        label: '重连',
      },
    ]);
  });

  it('up 未落锚点 → 端点不变', () => {
    const state = twoNodeEdge();
    const down = handlePointerDown(ctxWith(state), evt(400, 340, { kind: 'edgeEndpoint', edgeId: 'e1', end: 'target' }));
    // up target { kind:'canvas' } → 无 transactions
    const up = handlePointerUp({ state, tool: down.tool! }, evt(250, 100, { kind: 'canvas' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toBeUndefined();
  });

  it('重连到 source 自身节点也允许(不同锚点)', () => {
    // 合法,只校验落点是 anchor
    const state = twoNodeEdge();
    const down = handlePointerDown(ctxWith(state), evt(400, 340, { kind: 'edgeEndpoint', edgeId: 'e1', end: 'target' }));
    const up = handlePointerUp({ state, tool: down.tool! }, evt(60, 0, { kind: 'anchor', nodeId: 'n1', anchor: 'top' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toEqual([
      {
        steps: [{ kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { target: { nodeId: 'n1', anchor: 'top' } } }],
        label: '重连',
      },
    ]);
  });

  it('重连 source 端：updateEdge source 更新', () => {
    const state = twoNodeEdge();
    const down = handlePointerDown(ctxWith(state), evt(120, 40, { kind: 'edgeEndpoint', edgeId: 'e1', end: 'source' }));
    expect(down.tool).toMatchObject({ name: 'reconnecting', edgeId: 'e1', end: 'source' });
    const up = handlePointerUp({ state, tool: down.tool! }, evt(0, 40, { kind: 'anchor', nodeId: 'n1', anchor: 'left' }));
    expect(up.transactions).toEqual([
      {
        steps: [{ kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { source: { nodeId: 'n1', anchor: 'left' } } }],
        label: '重连',
      },
    ]);
  });

  it('up 落节点本体 → 端点存 fx/fy(相对 0-1),anchor 取最近边', () => {
    // 节点 C (400,300,100,100);up target { kind:'node', id:'c' } world (450,300)
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 600, 500, 'n2');
    const nc: ShapeNode = { ...createNode('rect', 400, 300, 'c'), width: 100, height: 100 };
    const e1 = createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1');
    const state = makeState([n1, n2, nc], [e1]);
    const down = handlePointerDown(ctxWith(state), evt(600, 540, { kind: 'edgeEndpoint', edgeId: 'e1', end: 'target' }));
    const up = handlePointerUp({ state, tool: down.tool! }, evt(450, 300, { kind: 'node', id: 'c' }));
    // → updateEdge target: { nodeId:'c', anchor:'top', fx:0.5, fy:0 }
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toEqual([
      {
        steps: [
          {
            kind: 'updateEdge',
            pageId: pid,
            id: 'e1',
            attrs: { target: { nodeId: 'c', anchor: 'top', fx: 0.5, fy: 0 } },
          },
        ],
        label: '重连',
      },
    ]);
  });

  it('up 落缺失节点引用的 node target → 无事务回 idle', () => {
    const state = twoNodeEdge();
    const down = handlePointerDown(ctxWith(state), evt(400, 340, { kind: 'edgeEndpoint', edgeId: 'e1', end: 'target' }));
    const up = handlePointerUp({ state, tool: down.tool! }, evt(0, 0, { kind: 'node', id: 'ghost' }));
    expect(up).toEqual({ tool: idle });
  });

  it('down 缺失边的 endpoint handle → 不崩溃，仅结束编辑态', () => {
    const empty = makeState([createNode('rect', 0, 0, 'n1')]);
    expect(
      handlePointerDown(ctxWith(empty), evt(0, 0, { kind: 'edgeEndpoint', edgeId: 'nope', end: 'source' })),
    ).toEqual({ setEditing: null });
  });
});
