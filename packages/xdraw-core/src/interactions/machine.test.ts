import { describe, it, expect } from 'vitest';
import {
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  handleDoubleClick,
  expandWithGroup,
  selectionTr,
  type MachineContext,
  type PointerEvt,
  type ToolState,
} from './machine';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState, Selection, ShapeNode } from '../core/model/types';

const pid = 'p1';
const idle: ToolState = { name: 'idle' };

function makeState(nodes: ShapeNode[], selection: Selection = { nodeIds: [], edgeIds: [] }): EditorState {
  const page = createPage('P1', pid);
  for (const n of nodes) {
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
  }
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection, meta: { currentPageId: pid } };
}

function ctxWith(
  state: EditorState,
  tool: ToolState = idle,
  snapToGrid?: boolean,
  extra: Partial<MachineContext> = {},
): MachineContext {
  return { state, tool, snapToGrid, ...extra };
}

function evt(x: number, y: number, target: PointerEvt['target'], shiftKey = false): PointerEvt {
  return { world: { x, y }, shiftKey, target };
}

describe('selectionTr', () => {
  it('产出 addToHistory:false 的 setSelection 事务', () => {
    const sel: Selection = { nodeIds: ['n1'], edgeIds: [] };
    expect(selectionTr(sel)).toEqual({
      steps: [{ kind: 'setSelection', selection: sel }],
      addToHistory: false,
    });
  });
});

describe('expandWithGroup', () => {
  it('将同 groupId 的节点并入，去重且保持 nodeOrder 顺序', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' };
    const n2 = { ...createNode('rect', 200, 0, 'n2'), groupId: 'g' };
    const n3 = createNode('rect', 400, 0, 'n3');
    const state = makeState([n2, n1, n3]); // nodeOrder: n2, n1, n3
    const page = state.doc.pages[0];
    expect(expandWithGroup(page, ['n1'])).toEqual(['n2', 'n1']);
    expect(expandWithGroup(page, ['n1', 'n2'])).toEqual(['n2', 'n1']);
    expect(expandWithGroup(page, ['n3'])).toEqual(['n3']);
  });
});

describe('down on node：选中', () => {
  it('点击未选中节点 → 选中该节点，tool=maybeMove', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.tool).toEqual({ name: 'maybeMove', startWorld: { x: 5, y: 5 } });
    expect(r.transactions).toEqual([selectionTr({ nodeIds: ['n1'], edgeIds: [] })]);
  });

  it('点击已选中节点（无 shift）→ 不产事务，仅进入 maybeMove', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')], { nodeIds: ['n1'], edgeIds: [] });
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.tool).toEqual({ name: 'maybeMove', startWorld: { x: 5, y: 5 } });
    expect(r.transactions).toEqual([]);
  });

  it('shift 点击未选中节点 → toggle 加入现有选区', () => {
    const state = makeState(
      [createNode('rect', 0, 0, 'n1'), createNode('rect', 200, 0, 'n2')],
      { nodeIds: ['n1'], edgeIds: [] },
    );
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n2' }, true));
    expect(r.transactions).toEqual([selectionTr({ nodeIds: ['n1', 'n2'], edgeIds: [] })]);
  });

  it('shift 点击已选中节点 → toggle 移出选区', () => {
    const state = makeState(
      [createNode('rect', 0, 0, 'n1'), createNode('rect', 200, 0, 'n2')],
      { nodeIds: ['n1', 'n2'], edgeIds: [] },
    );
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }, true));
    expect(r.transactions).toEqual([selectionTr({ nodeIds: ['n2'], edgeIds: [] })]);
  });

  it('点击组成员 → 选中整组（group 扩展）', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' };
    const n2 = { ...createNode('rect', 200, 0, 'n2'), groupId: 'g' };
    const n3 = createNode('rect', 400, 0, 'n3');
    const state = makeState([n1, n2, n3]);
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.transactions).toEqual([selectionTr({ nodeIds: ['n1', 'n2'], edgeIds: [] })]);
  });

  it('点击已整组选中的组成员 → 不产事务，仅进入 maybeMove', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' };
    const n2 = { ...createNode('rect', 200, 0, 'n2'), groupId: 'g' };
    const state = makeState([n1, n2], { nodeIds: ['n1', 'n2'], edgeIds: [] });
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n2' }));
    expect(r.tool).toEqual({ name: 'maybeMove', startWorld: { x: 5, y: 5 } });
    expect(r.transactions).toEqual([]);
  });

  it('shift 点击未选中的组成员 → 整组加入选区', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' };
    const n2 = { ...createNode('rect', 200, 0, 'n2'), groupId: 'g' };
    const n3 = createNode('rect', 400, 0, 'n3');
    const state = makeState([n1, n2, n3], { nodeIds: ['n3'], edgeIds: [] });
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }, true));
    expect(r.transactions).toEqual([selectionTr({ nodeIds: ['n3', 'n1', 'n2'], edgeIds: [] })]);
  });

  it('shift 点击已整组选中的组成员 → 整组移出选区', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' };
    const n2 = { ...createNode('rect', 200, 0, 'n2'), groupId: 'g' };
    const n3 = createNode('rect', 400, 0, 'n3');
    const state = makeState([n1, n2, n3], { nodeIds: ['n1', 'n2', 'n3'], edgeIds: [] });
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }, true));
    expect(r.transactions).toEqual([selectionTr({ nodeIds: ['n3'], edgeIds: [] })]);
  });
});

describe('拖动移动', () => {
  it('拖动节点产出 original+delta 的 updateNode，且包裹在 transient 中', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, { world: { x: 10, y: 10 }, shiftKey: false, target: { kind: 'node', id: 'n1' } });
    expect(down.tool).toEqual({ name: 'maybeMove', startWorld: { x: 10, y: 10 } });
    const move1 = handlePointerMove({ ...ctx, tool: down.tool! }, { world: { x: 60, y: 40 }, shiftKey: false, target: { kind: 'canvas' } });
    expect(move1.beginTransient).toBe('移动');
    const move2 = handlePointerMove({ ...ctx, tool: move1.tool! }, { world: { x: 60, y: 40 }, shiftKey: false, target: { kind: 'canvas' } });
    expect(move2.transactions![0].steps).toEqual([{ kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 50, y: 30 } }]);
    const up = handlePointerUp({ ...ctx, tool: move1.tool! }, { world: { x: 60, y: 40 }, shiftKey: false, target: { kind: 'canvas' } });
    expect(up.endTransient).toBe(true);
    expect(up.tool).toEqual({ name: 'idle' });
  });

  it('位移未超过阈值（3 世界单位）时不进入 moving', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(10, 10, { kind: 'node', id: 'n1' }));
    // hypot(2,2) ≈ 2.83 ≤ 3 → 保持 maybeMove
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(12, 12, { kind: 'canvas' }));
    expect(move.beginTransient).toBeUndefined();
    expect(move.tool).toBeUndefined();
    expect(move.transactions).toBeUndefined();
    // hypot(10,10) > 3 → 进入 moving
    const move2 = handlePointerMove({ ...ctx, tool: down.tool! }, evt(20, 20, { kind: 'canvas' }));
    expect(move2.beginTransient).toBe('移动');
    expect(move2.tool).toEqual({
      name: 'moving',
      startWorld: { x: 10, y: 10 },
      originals: { n1: { x: 0, y: 0 } },
    });
  });

  it('moving 中的 updateNode 事务 addToHistory 为默认（进入 transient）', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')], { nodeIds: ['n1'], edgeIds: [] });
    const moving: ToolState = { name: 'moving', startWorld: { x: 0, y: 0 }, originals: { n1: { x: 0, y: 0 } } };
    const r = handlePointerMove(ctxWith(state, moving), evt(7, 9, { kind: 'canvas' }));
    expect(r.transactions![0].addToHistory).toBeUndefined();
  });

  it('多选拖动：每个选中节点各产出一条 updateNode', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 200, 100, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n1', 'n2'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(0, 0, { kind: 'node', id: 'n1' }));
    const move1 = handlePointerMove({ ...ctx, tool: down.tool! }, evt(10, 20, { kind: 'canvas' }));
    expect(move1.tool).toMatchObject({ originals: { n1: { x: 0, y: 0 }, n2: { x: 200, y: 100 } } });
    const move2 = handlePointerMove({ ...ctx, tool: move1.tool! }, evt(30, 40, { kind: 'canvas' }));
    expect(move2.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 30, y: 40 } },
      { kind: 'updateNode', pageId: pid, id: 'n2', attrs: { x: 230, y: 140 } },
    ]);
  });

  it('maybeMove 直接 up（单击）→ 回 idle，无 endTransient 无事务', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(10, 10, { kind: 'node', id: 'n1' }));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(10, 10, { kind: 'node', id: 'n1' }));
    expect(up.tool).toEqual(idle);
    expect(up.endTransient).toBeUndefined();
    expect(up.transactions).toBeUndefined();
  });
});

describe('缩放', () => {
  it('down on handle → resizing：originals 快照 + groupBBox 并集 + beginTransient', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), width: 100, height: 100 };
    const n2 = { ...createNode('rect', 200, 100, 'n2'), width: 100, height: 100 };
    const state = makeState([n1, n2], { nodeIds: ['n1', 'n2'], edgeIds: [] });
    const r = handlePointerDown(ctxWith(state), evt(300, 200, { kind: 'handle', handle: 'se' }));
    expect(r.beginTransient).toBe('缩放');
    expect(r.tool).toMatchObject({
      name: 'resizing',
      handle: 'se',
      groupBBox: { x: 0, y: 0, width: 300, height: 200 },
    });
    const t = r.tool as Extract<ToolState, { name: 'resizing' }>;
    expect(t.originals['n1']).toEqual(n1);
    expect(t.originals['n2']).toEqual(n2);
  });

  it('空选区 down on handle → 无操作（仅清除编辑态）', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerDown(ctxWith(state), evt(0, 0, { kind: 'handle', handle: 'se' }));
    expect(r).toEqual({ setEditing: null });
  });

  it('单节点缩放：move 产出 resize 后的 updateNode，up 结束 transient', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // 120x80
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(120, 80, { kind: 'handle', handle: 'se' }));
    // se 手柄起点 (120,80)；移到 (150,120) → dx=30, dy=40
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(150, 120, { kind: 'canvas' }));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 150, height: 120 } },
    ]);
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(150, 120, { kind: 'canvas' }));
    expect(up.endTransient).toBe(true);
    expect(up.tool).toEqual(idle);
  });

  it('多节点缩放：按 mapBBox 比例映射每个节点', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), width: 100, height: 100 };
    const n2 = { ...createNode('rect', 100, 0, 'n2'), width: 100, height: 100 };
    const state = makeState([n1, n2], { nodeIds: ['n1', 'n2'], edgeIds: [] });
    const ctx = ctxWith(state);
    // groupBBox (0,0,200,100)；e 手柄起点 (200,50)；移到 (300,50) → dx=100 → 新组框 (0,0,300,100)，sx=1.5
    const down = handlePointerDown(ctx, evt(200, 50, { kind: 'handle', handle: 'e' }));
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(300, 50, { kind: 'canvas' }));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 150, height: 100 } },
      { kind: 'updateNode', pageId: pid, id: 'n2', attrs: { x: 150, y: 0, width: 150, height: 100 } },
    ]);
  });

  it('w 手柄向左拖过对侧 → 夹住最小尺寸', () => {
    const n1 = createNode('rect', 100, 100, 'n1'); // 120x80
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    // w 手柄起点 (100,140)；拖到 (1000,140) → dx=900 → width 夹到 10，x=100+120-10=210
    const down = handlePointerDown(ctx, evt(100, 140, { kind: 'handle', handle: 'w' }));
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(1000, 140, { kind: 'canvas' }));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 210, y: 100, width: 10, height: 80 } },
    ]);
  });
});

describe('框选 marquee', () => {
  it('down on canvas → marquee；move 更新 currentWorld；up 命中节点产出 selectionTr', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // (0,0,120,80)
    const n2 = createNode('rect', 500, 500, 'n2');
    const state = makeState([n1, n2]);
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(-10, -10, { kind: 'canvas' }));
    expect(down.tool).toEqual({ name: 'marquee', startWorld: { x: -10, y: -10 }, currentWorld: { x: -10, y: -10 } });
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(100, 100, { kind: 'canvas' }));
    expect(move.tool).toMatchObject({ name: 'marquee', currentWorld: { x: 100, y: 100 } });
    const up = handlePointerUp({ ...ctx, tool: move.tool! }, evt(200, 200, { kind: 'canvas' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toEqual([selectionTr({ nodeIds: ['n1'], edgeIds: [] })]);
  });

  it('shift 框选 → 命中并入现有选区（按 nodeOrder 排序）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 500, 500, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n2'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(-10, -10, { kind: 'canvas' }, true));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(200, 200, { kind: 'canvas' }, true));
    expect(up.transactions).toEqual([selectionTr({ nodeIds: ['n1', 'n2'], edgeIds: [] })]);
  });

  it('框选未命中（无 shift）→ 清空选区', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(1000, 1000, { kind: 'canvas' }));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(1100, 1100, { kind: 'canvas' }));
    expect(up.transactions).toEqual([selectionTr({ nodeIds: [], edgeIds: [] })]);
  });

  it('hidden 节点不参与框选命中（v4）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = { ...createNode('rect', 20, 20, 'n2'), hidden: true }; // 与 n1 同区但被隐藏
    const state = makeState([n1, n2]);
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(-10, -10, { kind: 'canvas' }));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(200, 200, { kind: 'canvas' }));
    expect(up.transactions).toEqual([selectionTr({ nodeIds: ['n1'], edgeIds: [] })]);
  });

  it('shift 框选合并时 hidden 命中不并入选区（v4）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = { ...createNode('rect', 20, 20, 'n2'), hidden: true };
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    // 框只盖住 hidden 的 n2：选区应保持只有 n1
    const down = handlePointerDown(ctx, evt(15, 15, { kind: 'canvas' }, true));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(200, 200, { kind: 'canvas' }, true));
    expect(up.transactions).toEqual([selectionTr({ nodeIds: ['n1'], edgeIds: [] })]);
  });
});

describe('连线 connecting', () => {
  const setup = () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 300, 0, 'n2');
    return makeState([n1, n2]);
  };

  it('down on anchor → connecting；move 更新 currentWorld；up on 另一节点 anchor → insertEdge + 选中该边', () => {
    const state = setup();
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(120, 40, { kind: 'anchor', nodeId: 'n1', anchor: 'right' }));
    expect(down.tool).toEqual({
      name: 'connecting',
      sourceNodeId: 'n1',
      sourceAnchor: 'right',
      currentWorld: { x: 120, y: 40 },
    });
    expect(down.transactions).toBeUndefined();
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(200, 50, { kind: 'canvas' }));
    expect(move.tool).toMatchObject({ name: 'connecting', currentWorld: { x: 200, y: 50 } });
    const up = handlePointerUp({ ...ctx, tool: move.tool! }, evt(300, 40, { kind: 'anchor', nodeId: 'n2', anchor: 'left' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toHaveLength(2);
    const [insertTr, selTr] = up.transactions!;
    expect(insertTr.steps).toHaveLength(1);
    const step = insertTr.steps[0];
    if (step.kind !== 'insertEdge') throw new Error('expected insertEdge');
    expect(step.pageId).toBe(pid);
    expect(step.edge.source).toEqual({ nodeId: 'n1', anchor: 'right' });
    expect(step.edge.target).toEqual({ nodeId: 'n2', anchor: 'left' });
    expect(selTr).toEqual(selectionTr({ nodeIds: [], edgeIds: [step.edge.id] }));
  });

  it('up 在非 anchor 处 → 取消，回 idle 不产事务', () => {
    const state = setup();
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(120, 40, { kind: 'anchor', nodeId: 'n1', anchor: 'right' }));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(200, 200, { kind: 'canvas' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toBeUndefined();
  });

  it('up 在源节点自身 anchor → 取消，不产事务', () => {
    const state = setup();
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(120, 40, { kind: 'anchor', nodeId: 'n1', anchor: 'right' }));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(60, 0, { kind: 'anchor', nodeId: 'n1', anchor: 'top' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toBeUndefined();
  });

  it('up 落目标节点本体 → target 存 fx/fy(相对 0-1),anchor 取最近边', () => {
    const state = setup(); // n2 = rect (300,0,120,80)
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(120, 40, { kind: 'anchor', nodeId: 'n1', anchor: 'right' }));
    // 落点 (300,40)：fx=0/120=0 → left 边，fy=40/80=0.5
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(300, 40, { kind: 'node', id: 'n2' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toHaveLength(2);
    const step = up.transactions![0].steps[0];
    if (step.kind !== 'insertEdge') throw new Error('expected insertEdge');
    expect(step.edge.target).toEqual({ nodeId: 'n2', anchor: 'left', fx: 0, fy: 0.5 });
    expect(up.transactions![0].label).toBe('连线');
  });

  it('up 在源节点本体 → 取消，不产事务', () => {
    const state = setup();
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(120, 40, { kind: 'anchor', nodeId: 'n1', anchor: 'right' }));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(60, 40, { kind: 'node', id: 'n1' }));
    expect(up.tool).toEqual(idle);
    expect(up.transactions).toBeUndefined();
  });
});

describe('边选中与文本编辑', () => {
  it('down on edge → 选中该边', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerDown(ctxWith(state), evt(50, 50, { kind: 'edge', id: 'e1' }));
    expect(r.transactions).toEqual([selectionTr({ nodeIds: [], edgeIds: ['e1'] })]);
    expect(r.tool).toBeUndefined();
  });

  it('双击节点 → setEditing: id，同时清边编辑', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handleDoubleClick(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.setEditing).toBe('n1');
    expect(r.setEditingEdge).toBeNull();
  });

  it('双击边 → setEditingEdge: id，同时清节点编辑', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handleDoubleClick(ctxWith(state), evt(50, 50, { kind: 'edge', id: 'e1' }));
    expect(r.setEditingEdge).toBe('e1');
    expect(r.setEditing).toBeNull();
  });

  it('双击画布 → 不产出编辑态', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    expect(handleDoubleClick(ctxWith(state), evt(5, 5, { kind: 'canvas' }))).toEqual({});
  });

  it('stylePick 态双击节点 → 守卫返回空，不进编辑', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const ctx = ctxWith(state, { name: 'stylePick', style: { fill: '#f00' } });
    expect(handleDoubleClick(ctx, evt(5, 5, { kind: 'node', id: 'n1' }))).toEqual({});
  });

  it('stylePick 双击序列：第一次 down 应用样式（updateNode）回 idle，dblclick 凭信号抑制编辑', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1'), createNode('rect', 200, 0, 'n2')]);
    const down = handlePointerDown(
      ctxWith(state, { name: 'stylePick', style: { fill: '#f00' } }),
      evt(205, 5, { kind: 'node', id: 'n2' }),
    );
    // 应用样式：有 updateNode 事务、styleApplied 信号、tool 回 idle
    expect(down.transactions).toEqual([
      { steps: [{ kind: 'updateNode', pageId: pid, id: 'n2', attrs: { fill: '#f00' } }], label: '粘贴样式' },
    ]);
    expect(down.styleApplied).toBe(true);
    expect(down.tool).toEqual(idle);
    // dblclick 到达时 tool 已是 idle：凭 recentStyleApplied 信号抑制进编辑
    expect(
      handleDoubleClick({ ...ctxWith(state), recentStyleApplied: true }, evt(205, 5, { kind: 'node', id: 'n2' })),
    ).toEqual({});
    // 无信号（普通双击）仍正常进编辑
    expect(handleDoubleClick(ctxWith(state), evt(205, 5, { kind: 'node', id: 'n2' })).setEditing).toBe('n2');
  });

  it('pointerdown 在节点上 → 清除编辑态（setEditing: null）', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.setEditing).toBeNull();
  });

  it('pointerdown 在画布空白 → 清除编辑态（setEditing: null）', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const r = handlePointerDown(ctxWith(state), evt(500, 500, { kind: 'canvas' }));
    expect(r.setEditing).toBeNull();
  });
});

describe('智能对齐与吸附', () => {
  const moving = (orig: Record<string, { x: number; y: number }>, start = { x: 0, y: 0 }): ToolState => ({
    name: 'moving',
    startWorld: start,
    originals: orig,
  });

  it('moving：拖动靠近其他节点左边缘 → 对象吸附修正 dx 并 setGuides', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // 120x80
    const n2 = createNode('rect', 300, 300, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // dx=303 → n1 左边缘 303，n2 左边缘 300（diff -3 ≤ 5）→ 吸附到 300
    const r = handlePointerMove(ctxWith(state, moving({ n1: { x: 0, y: 0 } })), evt(303, 0, { kind: 'canvas' }));
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 300, y: 0 } },
    ]);
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 300 }]);
  });

  it('moving：对象吸附优先于网格吸附（命中 guide 的轴不再网格取整）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 303, 300, 'n2'); // 303 非网格倍数
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // dx=300：网格会保持 300，但 n2 左边缘 303（diff +3）→ 对象吸附胜 → x=303
    // dy=9：无 guide → 网格吸附 → y=10
    const r = handlePointerMove(ctxWith(state, moving({ n1: { x: 0, y: 0 } })), evt(300, 9, { kind: 'canvas' }));
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 303, y: 10 } },
    ]);
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 303 }]);
  });

  it('moving：默认 snapToGrid 开启，无对象命中时坐标取整到网格', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const r = handlePointerMove(ctxWith(state, moving({ n1: { x: 0, y: 0 } })), evt(7, 9, { kind: 'canvas' }));
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 10, y: 10 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });

  it('moving：snapToGrid=false 时使用原始 delta（非网格倍数）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const r = handlePointerMove(
      ctxWith(state, moving({ n1: { x: 0, y: 0 } }), false),
      evt(7, 9, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 7, y: 9 } },
    ]);
  });

  it('moving：多选拖动以组框参与吸附', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // 120x80
    const n2 = createNode('rect', 200, 100, 'n2'); // 组框 (0,0,320,180)
    const n3 = createNode('rect', 323, 400, 'n3');
    const state = makeState([n1, n2, n3], { nodeIds: ['n1', 'n2'], edgeIds: [] });
    // dx=0：组框右缘 320 vs n3 左缘 323（diff +3）→ 吸附 dx=+3
    const r = handlePointerMove(
      ctxWith(state, moving({ n1: { x: 0, y: 0 }, n2: { x: 200, y: 100 } })),
      evt(0, 0, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 3, y: 0 } },
      { kind: 'updateNode', pageId: pid, id: 'n2', attrs: { x: 203, y: 100 } },
    ]);
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 323 }]);
  });

  it('moving/resizing 结束时 up 清空 guides', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const upMove = handlePointerUp(ctxWith(state, moving({ n1: { x: 0, y: 0 } })), evt(10, 10, { kind: 'canvas' }));
    expect(upMove.setGuides).toEqual([]);
    const resizing: ToolState = {
      name: 'resizing',
      handle: 'se',
      originals: { n1 },
      groupBBox: { x: 0, y: 0, width: 120, height: 80 },
    };
    const upResize = handlePointerUp(ctxWith(state, resizing), evt(150, 120, { kind: 'canvas' }));
    expect(upResize.setGuides).toEqual([]);
  });

  it('resizing：移动边吸附到其他节点边缘', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // 120x80
    const n2 = createNode('rect', 300, 300, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // se 手柄起点 (120,80)；evt (303,80) → dx=183 → 右缘 303 vs n2 左缘 300 → 吸附 width=300
    const r = handlePointerMove(
      ctxWith(state, { name: 'resizing', handle: 'se', originals: { n1 }, groupBBox: { x: 0, y: 0, width: 120, height: 80 } }),
      evt(303, 80, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 300, height: 80 } },
    ]);
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 300 }]);
  });

  it('resizing：静止边不参与吸附（e 手柄拖动时左缘不吸附）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 2, 300, 'n2'); // 左缘 2，距 n1 左缘 0 仅 2
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // e 手柄起点 (120,40)；evt (200,40) → dx=80 → width 200；左缘静止不吸附
    const r = handlePointerMove(
      ctxWith(state, { name: 'resizing', handle: 'e', originals: { n1 }, groupBBox: { x: 0, y: 0, width: 120, height: 80 } }),
      evt(200, 40, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 200, height: 80 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });

  it('moving：阈值按屏幕像素换算——zoom=2 时 2 世界单位偏差（4 屏幕 px）吸附', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 302, 300, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // dx=300 → n1 左缘 300 vs n2 左缘 302（diff 2 世界 = 4 屏幕 px < 5）→ 吸附到 302
    const r = handlePointerMove(
      ctxWith(state, moving({ n1: { x: 0, y: 0 } }), undefined, { viewport: { x: 0, y: 0, zoom: 2 } }),
      evt(300, 0, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 302, y: 0 } },
    ]);
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 302 }]);
  });

  it('moving：阈值按屏幕像素换算——zoom=2 时 3 世界单位偏差（6 屏幕 px）不吸附', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 303, 300, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // dx=300 → n1 左缘 300 vs n2 左缘 303（diff 3 世界 = 6 屏幕 px > 5）→ 不吸附（300 已是网格点）
    const r = handlePointerMove(
      ctxWith(state, moving({ n1: { x: 0, y: 0 } }), undefined, { viewport: { x: 0, y: 0, zoom: 2 } }),
      evt(300, 0, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 300, y: 0 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });

  it('moving：zoom=0.5 时阈值放宽到 10 世界单位（8 世界 = 4 屏幕 px 吸附）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 308, 300, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // dx=300 → n1 左缘 300 vs n2 左缘 308（diff 8 世界 = 4 屏幕 px < 5）→ 吸附到 308
    const r = handlePointerMove(
      ctxWith(state, moving({ n1: { x: 0, y: 0 } }), undefined, { viewport: { x: 0, y: 0, zoom: 0.5 } }),
      evt(300, 0, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 308, y: 0 } },
    ]);
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 308 }]);
  });

  it('moving：guidesEnabled=false 跳过对象吸附，网格兜底不受影响', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 303, 300, 'n2'); // 左缘 303 非网格倍数
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // 默认会对象吸附到 303；guidesEnabled=false → 不吸，走网格 → x=300，dy=9 → y=10
    const r = handlePointerMove(
      ctxWith(state, moving({ n1: { x: 0, y: 0 } }), undefined, { guidesEnabled: false }),
      evt(300, 9, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 300, y: 10 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });

  it('moving：拖入两节点间隙的等分点 → 等间距吸附 + spacing guides', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // 120x80，x: 0..120
    const n2 = createNode('rect', 300, 0, 'n2'); // x: 300..420，间隙 180
    const n3 = createNode('rect', 0, 400, 'n3');
    const state = makeState([n1, n2, n3], { nodeIds: ['n3'], edgeIds: [] });
    // dx=153 → n3 x=153；等分点 = 120 + (180-120)/2 = 150（diff -3 ≤ 5）→ 吸附到 150
    const r = handlePointerMove(ctxWith(state, moving({ n3: { x: 0, y: 400 } })), evt(153, 0, { kind: 'canvas' }));
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n3', attrs: { x: 150, y: 400 } },
    ]);
    // 间隙段 pos = n3 吸附后 y 中心 440；两段各 30
    expect(r.setGuides).toEqual([
      { axis: 'v', kind: 'spacing', pos: 440, from: 120, to: 150, gap: 30 },
      { axis: 'v', kind: 'spacing', pos: 440, from: 270, to: 300, gap: 30 },
    ]);
  });

  it('moving：与既有间距相等 → 吸附并标注参照段与新段', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // x: 0..120
    const n2 = createNode('rect', 200, 0, 'n2'); // x: 200..320，既有间隙 80
    const n3 = createNode('rect', 0, 400, 'n3');
    const state = makeState([n1, n2, n3], { nodeIds: ['n3'], edgeIds: [] });
    // dx=403 → n3 x=403；贴 n2 右侧使新间隙 = 80 → 目标 x=400（diff -3）
    const r = handlePointerMove(ctxWith(state, moving({ n3: { x: 0, y: 400 } })), evt(403, 0, { kind: 'canvas' }));
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n3', attrs: { x: 400, y: 400 } },
    ]);
    expect(r.setGuides).toEqual([
      { axis: 'v', kind: 'spacing', pos: 440, from: 120, to: 200, gap: 80 },
      { axis: 'v', kind: 'spacing', pos: 440, from: 320, to: 400, gap: 80 },
    ]);
  });

  it('moving：align 命中的轴不再计算 spacing（align 优先）', () => {
    const n1 = createNode('rect', 0, 0, 'n1'); // x: 0..120
    const n2 = createNode('rect', 200, 0, 'n2'); // x: 200..320，间隙 80
    // 小参照物 nc 左缘 400：拖动落点 x=403 同时满足 align（diff -3）与「贴 n2 右侧等距 80」（diff -3）
    const nc = { ...createNode('rect', 0, 0, 'nc'), x: 394, y: 600, width: 6, height: 6 };
    const n3 = createNode('rect', 0, 400, 'n3');
    const state = makeState([n1, n2, nc, n3], { nodeIds: ['n3'], edgeIds: [] });
    const r = handlePointerMove(ctxWith(state, moving({ n3: { x: 0, y: 400 } })), evt(403, 0, { kind: 'canvas' }));
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n3', attrs: { x: 400, y: 400 } },
    ]);
    // align 胜出：只有 align 贯穿线，无 spacing 段
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 400 }]);
  });

  it('moving：guidesEnabled=false 同样跳过等间距吸附', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 300, 0, 'n2');
    const n3 = createNode('rect', 0, 400, 'n3');
    const state = makeState([n1, n2, n3], { nodeIds: ['n3'], edgeIds: [] });
    // 等分点 150；guidesEnabled=false → 不吸，dx=157 走网格 → x=160
    const r = handlePointerMove(
      ctxWith(state, moving({ n3: { x: 0, y: 400 } }), undefined, { guidesEnabled: false }),
      evt(157, 0, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n3', attrs: { x: 160, y: 400 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });

  it('resizing：阈值按屏幕像素换算——zoom=2 时 2 世界单位偏差（4 屏幕 px）吸附', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 302, 300, 'n2');
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // se 起点 (120,80)；evt (300,80) → dx=180 → 右缘 300 vs n2 左缘 302（diff 2 世界 = 4 屏幕 px）→ 吸附 width=302
    const r = handlePointerMove(
      ctxWith(
        state,
        { name: 'resizing', handle: 'se', originals: { n1 }, groupBBox: { x: 0, y: 0, width: 120, height: 80 } },
        undefined,
        { viewport: { x: 0, y: 0, zoom: 2 } },
      ),
      evt(300, 80, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 302, height: 80 } },
    ]);
    expect(r.setGuides).toEqual([{ axis: 'v', kind: 'align', pos: 302 }]);
  });

  it('resizing：无对象可吸时移动边按网格取整兜底', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    // se 起点 (120,80)；evt (187,129) → 右缘 187→190，底缘 129→130
    const r = handlePointerMove(
      ctxWith(state, { name: 'resizing', handle: 'se', originals: { n1 }, groupBBox: { x: 0, y: 0, width: 120, height: 80 } }),
      evt(187, 129, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 190, height: 130 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });

  it('resizing：snapToGrid=false 时不做网格兜底（原始落点）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const r = handlePointerMove(
      ctxWith(
        state,
        { name: 'resizing', handle: 'se', originals: { n1 }, groupBBox: { x: 0, y: 0, width: 120, height: 80 } },
        false,
      ),
      evt(187, 129, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 187, height: 129 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });

  it('resizing：guidesEnabled=false 跳过对象吸附（网格兜底仍生效）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 297, 300, 'n2'); // 左缘 297 非网格倍数
    const state = makeState([n1, n2], { nodeIds: ['n1'], edgeIds: [] });
    // 默认会对象吸附到 297；guidesEnabled=false → 不吸，右缘 297 走网格 → width=300
    const r = handlePointerMove(
      ctxWith(
        state,
        { name: 'resizing', handle: 'se', originals: { n1 }, groupBBox: { x: 0, y: 0, width: 120, height: 80 } },
        undefined,
        { guidesEnabled: false },
      ),
      evt(297, 80, { kind: 'canvas' }),
    );
    expect(r.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 0, y: 0, width: 300, height: 80 } },
    ]);
    expect(r.setGuides).toEqual([]);
  });
});

describe('idle 状态', () => {
  it('idle 下 move/up 均为无操作', () => {
    const state = makeState([createNode('rect', 0, 0, 'n1')]);
    const ctx = ctxWith(state);
    expect(handlePointerMove(ctx, evt(5, 5, { kind: 'canvas' }))).toEqual({});
    expect(handlePointerUp(ctx, evt(5, 5, { kind: 'canvas' }))).toEqual({});
  });
});

describe('锁定节点守卫（可选中不可改）', () => {
  const lockedNode = (id: string, x = 0) => ({ ...createNode('rect', x, 0, id), locked: true });

  it('锁定节点可选中（pointerdown 正常进入 maybeMove）', () => {
    const state = makeState([lockedNode('n1')]);
    const r = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r.tool).toEqual({ name: 'maybeMove', startWorld: { x: 5, y: 5 } });
    expect(r.transactions).toEqual([selectionTr({ nodeIds: ['n1'], edgeIds: [] })]);
  });

  it('全锁选区拖动：永不进入 moving，不产生移动事务', () => {
    const state = makeState([lockedNode('n1')], { nodeIds: ['n1'], edgeIds: [] });
    const down = handlePointerDown(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    const move = handlePointerMove(ctxWith(state, down.tool!), evt(50, 50, { kind: 'node', id: 'n1' }));
    expect(move.tool?.name).not.toBe('moving');
    expect(move.transactions).toBeUndefined();
    expect(move.beginTransient).toBeUndefined();
  });

  it('混合选区拖动：originals 只含未锁成员（锁定节点原地不动）', () => {
    const state = makeState(
      [lockedNode('n1'), createNode('rect', 200, 0, 'n2')],
      { nodeIds: ['n1', 'n2'], edgeIds: [] },
    );
    const down = handlePointerDown(ctxWith(state), evt(205, 5, { kind: 'node', id: 'n2' }));
    const move = handlePointerMove(ctxWith(state, down.tool!), evt(250, 50, { kind: 'node', id: 'n2' }));
    expect(move.tool?.name).toBe('moving');
    const originals = (move.tool as { originals: Record<string, unknown> }).originals;
    expect(Object.keys(originals)).toEqual(['n2']);
  });

  it('任一选中节点锁定 → 不进入 resizing', () => {
    const state = makeState(
      [lockedNode('n1'), createNode('rect', 200, 0, 'n2')],
      { nodeIds: ['n1', 'n2'], edgeIds: [] },
    );
    const r = handlePointerDown(ctxWith(state), evt(0, 0, { kind: 'handle', handle: 'se' }));
    expect(r.tool?.name).not.toBe('resizing');
    expect(r.transactions).toBeUndefined();
  });

  it('锁定节点 → 不进入 rotating', () => {
    const state = makeState([lockedNode('n1')], { nodeIds: ['n1'], edgeIds: [] });
    const r = handlePointerDown(ctxWith(state), evt(60, -20, { kind: 'rotateHandle' }));
    expect(r.tool?.name).not.toBe('rotating');
  });

  it('双击锁定节点不进入文字编辑', () => {
    const state = makeState([lockedNode('n1')], { nodeIds: ['n1'], edgeIds: [] });
    const r = handleDoubleClick(ctxWith(state), evt(5, 5, { kind: 'node', id: 'n1' }));
    expect(r).toEqual({});
  });

  it('格式刷作用于锁定节点：取消且不产事务', () => {
    const state = makeState([lockedNode('n1')], { nodeIds: ['n1'], edgeIds: [] });
    const r = handlePointerDown(
      ctxWith(state, { name: 'stylePick', style: { fill: '#f00' } }),
      evt(5, 5, { kind: 'node', id: 'n1' }),
    );
    expect(r.tool).toEqual({ name: 'idle' });
    expect(r.transactions).toBeUndefined();
  });
});
