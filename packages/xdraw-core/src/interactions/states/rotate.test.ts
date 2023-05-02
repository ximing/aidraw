import { describe, it, expect } from 'vitest';
import { handlePointerDown, handlePointerMove, handlePointerUp, type MachineContext, type PointerEvt, type ToolState } from '../machine';
import { angleOf } from './rotate';
import { normalizeAngle } from '../../core/model/factories';
import { createNode, createPage } from '../../core/model/factories';
import { DOC_VERSION } from '../../core/model/migrate';
import type { EditorState, Selection, ShapeNode } from '../../core/model/types';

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

function ctxWith(state: EditorState, tool: ToolState = idle): MachineContext {
  return { state, tool };
}

function evt(x: number, y: number, target: PointerEvt['target'], shiftKey = false): PointerEvt {
  return { world: { x, y }, shiftKey, target };
}

describe('normalizeAngle', () => {
  it('normalizeAngle 归一', () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(370)).toBe(10);
  });

  it('边界：0/360/多圈负角', () => {
    expect(normalizeAngle(0)).toBe(0);
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(-360)).toBe(0);
    expect(normalizeAngle(-450)).toBe(270);
  });
});

describe('angleOf', () => {
  it('atan2 角度（度）：正右 0°，正上 -90°', () => {
    const c = { x: 50, y: 50 };
    expect(angleOf(c, { x: 120, y: 50 })).toBe(0);
    expect(angleOf(c, { x: 50, y: -20 })).toBe(-90);
    expect(angleOf(c, { x: 50, y: 120 })).toBe(90);
    expect(angleOf(c, { x: -20, y: 50 })).toBe(180);
  });
});

describe('旋转 rotating', () => {
  it('down rotateHandle → move:rotation 跟随指针角,单条 transient', () => {
    // 节点 (0,0,100,100),center(50,50);down 在 center 正上方 (50,-20)
    const n1 = { ...createNode('rect', 0, 0, 'n1'), width: 100, height: 100 };
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(50, -20, { kind: 'rotateHandle' }));
    expect(down.beginTransient).toBe('旋转');
    expect(down.tool).toEqual({
      name: 'rotating',
      center: { x: 50, y: 50 },
      startAngle: -90,
      originals: { n1: 0 },
    });
    // move 到 center 正右方 (120,50):startAngle=-90°,当前 0° → rotation=90
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(120, 50, { kind: 'canvas' }));
    expect(move.transactions).toHaveLength(1);
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { rotation: 90 } },
    ]);
    // 整个手势共用一个 transient：move 不再 begin/end
    expect(move.beginTransient).toBeUndefined();
    expect(move.endTransient).toBeUndefined();
  });

  it('Shift 锁 15° 步进', () => {
    // move 使理论角 100° → rotation=105
    const n1 = { ...createNode('rect', 0, 0, 'n1'), width: 100, height: 100 };
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    // down 在 center 正右方 (120,50) → startAngle=0
    const down = handlePointerDown(ctx, evt(120, 50, { kind: 'rotateHandle' }));
    // move 到 center 夹角 100° 处 → 理论 deg=100 → shift 锁 105
    const rad = (100 * Math.PI) / 180;
    const p = { x: 50 + 60 * Math.cos(rad), y: 50 + 60 * Math.sin(rad) };
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(p.x, p.y, { kind: 'canvas' }, true));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { rotation: 105 } },
    ]);
  });

  it('rotation 归一到 [0,360)：从 0° 逆时针转 90° → 270', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), width: 100, height: 100 };
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    // down 在 center 正右方 (120,50) → startAngle=0
    const down = handlePointerDown(ctx, evt(120, 50, { kind: 'rotateHandle' }));
    // move 到 center 正上方 (50,-20) → 当前角 -90° → deg=-90 → normalize 270
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(50, -20, { kind: 'canvas' }));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { rotation: 270 } },
    ]);
  });

  it('基于 original 累加：节点原 rotation=30，drag delta=90 → 120', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), width: 100, height: 100, rotation: 30 };
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(50, -20, { kind: 'rotateHandle' }));
    expect(down.tool).toMatchObject({ originals: { n1: 30 } });
    const move = handlePointerMove({ ...ctx, tool: down.tool! }, evt(120, 50, { kind: 'canvas' }));
    expect(move.transactions![0].steps).toEqual([
      { kind: 'updateNode', pageId: pid, id: 'n1', attrs: { rotation: 120 } },
    ]);
  });

  it('up → endTransient + idle', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), width: 100, height: 100 };
    const state = makeState([n1], { nodeIds: ['n1'], edgeIds: [] });
    const ctx = ctxWith(state);
    const down = handlePointerDown(ctx, evt(50, -20, { kind: 'rotateHandle' }));
    const up = handlePointerUp({ ...ctx, tool: down.tool! }, evt(120, 50, { kind: 'canvas' }));
    expect(up.endTransient).toBe(true);
    expect(up.tool).toEqual({ name: 'idle' });
  });

  it('空选区/多选 down on rotateHandle → 无操作（仅清除编辑态）', () => {
    const n1 = createNode('rect', 0, 0, 'n1');
    const n2 = createNode('rect', 200, 0, 'n2');
    expect(handlePointerDown(ctxWith(makeState([n1])), evt(0, 0, { kind: 'rotateHandle' }))).toEqual({ setEditing: null });
    const multi = makeState([n1, n2], { nodeIds: ['n1', 'n2'], edgeIds: [] });
    expect(handlePointerDown(ctxWith(multi), evt(0, 0, { kind: 'rotateHandle' }))).toEqual({ setEditing: null });
  });
});
