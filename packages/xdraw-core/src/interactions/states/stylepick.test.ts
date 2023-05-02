import { describe, it, expect } from 'vitest';
import {
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  type MachineContext,
  type PointerEvt,
  type ToolState,
} from '../machine';
import { createNode, createEdge, createPage } from '../../core/model/factories';
import { DOC_VERSION } from '../../core/model/migrate';
import type { Edge, EditorState, Selection, ShapeNode } from '../../core/model/types';

const pid = 'p1';
const idle: ToolState = { name: 'idle' };

function makeState(
  nodes: ShapeNode[],
  edges: Edge[] = [],
  selection: Selection = { nodeIds: [], edgeIds: [] },
): EditorState {
  const page = createPage('P1', pid);
  for (const n of nodes) {
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
  }
  for (const e of edges) {
    page.edges[e.id] = e;
    page.edgeOrder.push(e.id);
  }
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection, meta: { currentPageId: pid } };
}

function ctxWith(state: EditorState, tool: ToolState = idle): MachineContext {
  return { state, tool };
}

function evt(target: PointerEvt['target'], altKey = false): PointerEvt {
  return { world: { x: 5, y: 5 }, shiftKey: false, altKey, target };
}

/** 节点来源刷：fill/stroke/strokeWidth/fontSize 四键 */
const nodeBrush: ToolState = {
  name: 'stylePick',
  style: { fill: '#ff0000', stroke: '#00ff00', strokeWidth: 4, fontSize: 20 },
};
/** 边来源刷：stroke/strokeWidth/dash/arrowStart/arrowEnd/lineStyle 六键 */
const edgeBrush: ToolState = {
  name: 'stylePick',
  style: { stroke: '#0000ff', strokeWidth: 3, dash: true, arrowStart: true, arrowEnd: false, lineStyle: 'straight' },
};

function twoNodesWithEdge() {
  const n1 = createNode('rect', 0, 0, 'n1');
  const n2 = createNode('rect', 300, 0, 'n2');
  const e1 = createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1');
  return makeState([n1, n2], [e1]);
}

describe('Alt+点击吸取样式', () => {
  it('Alt+down 节点 → 进入 stylePick，样式取自节点，不产事务', () => {
    const n1 = { ...createNode('rect', 0, 0, 'n1'), fill: '#f0f' };
    const r = handlePointerDown(ctxWith(makeState([n1])), evt({ kind: 'node', id: 'n1' }, true));
    expect(r.tool).toEqual({
      name: 'stylePick',
      style: { fill: '#f0f', stroke: '#1e1e1e', strokeWidth: 2, fontSize: 14 },
    });
    expect(r.transactions).toBeUndefined();
    expect(r.setEditing).toBeNull();
  });

  it('Alt+down 边 → 进入 stylePick，样式取自边', () => {
    const state = twoNodesWithEdge();
    const e1 = { ...state.doc.pages[0].edges['e1']!, dash: true };
    state.doc.pages[0].edges['e1'] = e1;
    const r = handlePointerDown(ctxWith(state), evt({ kind: 'edge', id: 'e1' }, true));
    expect(r.tool).toEqual({
      name: 'stylePick',
      style: { stroke: '#1e1e1e', strokeWidth: 2, dash: true, arrowStart: false, arrowEnd: true, lineStyle: 'orthogonal' },
    });
    expect(r.transactions).toBeUndefined();
  });

  it('Alt+down 画布空白 → 不进入 stylePick（走正常 marquee）', () => {
    const r = handlePointerDown(ctxWith(makeState([createNode('rect', 0, 0, 'n1')])), evt({ kind: 'canvas' }, true));
    expect(r.tool).toMatchObject({ name: 'marquee' });
  });

  it('无 Alt down 节点 → 正常 maybeMove，不吸取', () => {
    const r = handlePointerDown(ctxWith(makeState([createNode('rect', 0, 0, 'n1')])), evt({ kind: 'node', id: 'n1' }));
    expect(r.tool).toMatchObject({ name: 'maybeMove' });
  });
});

describe('stylePick 态应用与取消', () => {
  it('down node → updateNode 应用样式（label 粘贴样式）+ tool 回 idle', () => {
    const r = handlePointerDown(ctxWith(twoNodesWithEdge(), nodeBrush), evt({ kind: 'node', id: 'n2' }));
    expect(r.tool).toEqual(idle);
    expect(r.transactions).toEqual([
      {
        steps: [
          { kind: 'updateNode', pageId: pid, id: 'n2', attrs: { fill: '#ff0000', stroke: '#00ff00', strokeWidth: 4, fontSize: 20 } },
        ],
        label: '粘贴样式',
      },
    ]);
  });

  it('down edge → updateEdge 应用边样式六键 + tool 回 idle', () => {
    const r = handlePointerDown(ctxWith(twoNodesWithEdge(), edgeBrush), evt({ kind: 'edge', id: 'e1' }));
    expect(r.tool).toEqual(idle);
    expect(r.transactions).toEqual([
      {
        steps: [
          {
            kind: 'updateEdge',
            pageId: pid,
            id: 'e1',
            attrs: { stroke: '#0000ff', strokeWidth: 3, dash: true, arrowStart: true, arrowEnd: false, lineStyle: 'straight' },
          },
        ],
        label: '粘贴样式',
      },
    ]);
  });

  it('跨类：边样式刷节点 → 只应用交集 stroke/strokeWidth', () => {
    const r = handlePointerDown(ctxWith(twoNodesWithEdge(), edgeBrush), evt({ kind: 'node', id: 'n1' }));
    expect(r.tool).toEqual(idle);
    expect(r.transactions).toEqual([
      {
        steps: [{ kind: 'updateNode', pageId: pid, id: 'n1', attrs: { stroke: '#0000ff', strokeWidth: 3 } }],
        label: '粘贴样式',
      },
    ]);
  });

  it('跨类：节点样式刷边 → 只应用交集 stroke/strokeWidth', () => {
    const r = handlePointerDown(ctxWith(twoNodesWithEdge(), nodeBrush), evt({ kind: 'edge', id: 'e1' }));
    expect(r.tool).toEqual(idle);
    expect(r.transactions).toEqual([
      {
        steps: [{ kind: 'updateEdge', pageId: pid, id: 'e1', attrs: { stroke: '#00ff00', strokeWidth: 4 } }],
        label: '粘贴样式',
      },
    ]);
  });

  it('down canvas → 取消回 idle，不产事务', () => {
    const r = handlePointerDown(ctxWith(twoNodesWithEdge(), nodeBrush), evt({ kind: 'canvas' }));
    expect(r.tool).toEqual(idle);
    expect(r.transactions).toBeUndefined();
    expect(r.setEditing).toBeNull();
  });

  it('stylePick 态下 Alt+down 节点 → 仍应用样式（不重新吸取），回 idle', () => {
    const r = handlePointerDown(ctxWith(twoNodesWithEdge(), nodeBrush), evt({ kind: 'node', id: 'n2' }, true));
    expect(r.tool).toEqual(idle);
    expect(r.transactions).toEqual([
      {
        steps: [
          { kind: 'updateNode', pageId: pid, id: 'n2', attrs: { fill: '#ff0000', stroke: '#00ff00', strokeWidth: 4, fontSize: 20 } },
        ],
        label: '粘贴样式',
      },
    ]);
  });

  it('stylePick 态 move/up 均为无操作', () => {
    const state = twoNodesWithEdge();
    expect(handlePointerMove(ctxWith(state, nodeBrush), evt({ kind: 'canvas' }))).toEqual({});
    expect(handlePointerUp(ctxWith(state, nodeBrush), evt({ kind: 'canvas' }))).toEqual({});
  });
});
