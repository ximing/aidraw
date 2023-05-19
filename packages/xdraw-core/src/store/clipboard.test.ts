import { describe, it, expect, beforeEach } from 'vitest';
import {
  serializeSelection,
  instantiateClipboard,
  writeClipboard,
  readClipboard,
  resetClipboard,
} from './clipboard';
import { createEditorStore } from './editorStore';
import { createInitialState } from '../core/state/initial';
import { applyTransaction } from '../core/state/transaction';
import { createNode, createEdge } from '../core/model/factories';
import type { EditorState } from '../core/model/types';

/** 构造三节点（n1,n2,n3）两边（e1: n1→n2, e2: n2→n3）的页面 */
function buildState(): EditorState {
  const base = createInitialState();
  const pageId = base.meta.currentPageId;
  const r = applyTransaction(base, {
    steps: [
      { kind: 'insertNode', pageId, node: createNode('rect', 0, 0, 'n1') },
      { kind: 'insertNode', pageId, node: createNode('rect', 100, 0, 'n2') },
      { kind: 'insertNode', pageId, node: createNode('rect', 200, 0, 'n3') },
      { kind: 'insertEdge', pageId, edge: createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1') },
      { kind: 'insertEdge', pageId, edge: createEdge({ nodeId: 'n2', anchor: 'right' }, { nodeId: 'n3', anchor: 'left' }, 'e2') },
    ],
  });
  return r.state;
}

describe('serializeSelection', () => {
  it('只序列化选中节点与两端都在选中的内部边', () => {
    let state = buildState();
    state = { ...state, selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } };
    const payload = JSON.parse(serializeSelection(state));
    expect(payload.nodes.map((n: { id: string }) => n.id).sort()).toEqual(['n1', 'n2']);
    // e1 两端都在选中内 → 含；e2 的 target n3 未选中 → 不含
    expect(payload.edges.map((e: { id: string }) => e.id)).toEqual(['e1']);
  });

  it('只选中边不选节点时 payload 为空（边必须两端节点都选中）', () => {
    let state = buildState();
    state = { ...state, selection: { nodeIds: [], edgeIds: ['e1'] } };
    const payload = JSON.parse(serializeSelection(state));
    expect(payload.nodes).toEqual([]);
    expect(payload.edges).toEqual([]);
  });

  it('空选区序列化为空 payload', () => {
    const payload = JSON.parse(serializeSelection(buildState()));
    expect(payload).toEqual({ nodes: [], edges: [] });
  });
});

describe('instantiateClipboard', () => {
  beforeEach(resetClipboard);

  it('重新生成 id、按 offset 偏移、边端点重映射，末尾 setSelection 指向新节点', () => {
    let state = buildState();
    const pageId = state.meta.currentPageId;
    state = { ...state, selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } };
    const json = serializeSelection(state);

    const steps = instantiateClipboard(json, 16, pageId);
    const inserted = applyTransaction({ ...state, selection: { nodeIds: [], edgeIds: [] } }, { steps }).state;
    const page = inserted.doc.pages[0];

    // 原节点仍在，新增 2 节点 1 边
    expect(Object.keys(page.nodes)).toHaveLength(5);
    expect(Object.keys(page.edges)).toHaveLength(3);

    const sel = inserted.selection;
    expect(sel.nodeIds).toHaveLength(2);
    expect(sel.edgeIds).toHaveLength(1);
    // 新 id 与原 id 不同
    for (const id of sel.nodeIds) expect(['n1', 'n2', 'n3']).not.toContain(id);
    // 偏移 16
    const xs = sel.nodeIds.map((id) => page.nodes[id]!.x).sort((a, b) => a - b);
    expect(xs).toEqual([16, 116]);
    // 新边端点指向新节点
    const newEdge = page.edges[sel.edgeIds[0]]!;
    expect(sel.nodeIds).toContain(newEdge.source.nodeId);
    expect(sel.nodeIds).toContain(newEdge.target.nodeId);
  });

  it('同一 json 两次实例化生成互不相同的 id', () => {
    let state = buildState();
    const pageId = state.meta.currentPageId;
    state = { ...state, selection: { nodeIds: ['n1'], edgeIds: [] } };
    const json = serializeSelection(state);
    const s1 = instantiateClipboard(json, 16, pageId);
    const s2 = instantiateClipboard(json, 32, pageId);
    const r = applyTransaction(state, { steps: [...s1, ...s2] });
    expect(Object.keys(r.state.doc.pages[0].nodes)).toHaveLength(5);
  });

  it('共享 groupId 的节点粘贴后仍同组且组 id 更新', () => {
    const base = createInitialState();
    const pageId = base.meta.currentPageId;
    const g1 = { ...createNode('rect', 0, 0, 'n1'), groupId: 'g1' };
    const g2 = { ...createNode('rect', 50, 0, 'n2'), groupId: 'g1' };
    let state = applyTransaction(base, {
      steps: [
        { kind: 'insertNode', pageId, node: g1 },
        { kind: 'insertNode', pageId, node: g2 },
        { kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } },
      ],
    }).state;
    const steps = instantiateClipboard(serializeSelection(state), 16, pageId);
    state = applyTransaction(state, { steps }).state;
    const page = state.doc.pages[0];
    const groups = state.selection.nodeIds.map((id) => page.nodes[id]!.groupId);
    expect(groups[0]).not.toBeNull();
    expect(groups[0]).toBe(groups[1]);
    expect(groups[0]).not.toBe('g1');
  });

  it('非法 json 返回空 steps', () => {
    expect(instantiateClipboard('not json', 16, 'p1')).toEqual([]);
    expect(instantiateClipboard('{"foo":1}', 16, 'p1')).toEqual([]);
  });
});

describe('模块级剪贴板与粘贴偏移', () => {
  beforeEach(resetClipboard);

  it('writeClipboard/readClipboard 往返', () => {
    expect(readClipboard()).toBeNull();
    writeClipboard('{"nodes":[],"edges":[]}');
    expect(readClipboard()).toBe('{"nodes":[],"edges":[]}');
  });

  it('粘贴偏移计数按实例持有：每次累加 16，resetPasteCount 后归零', () => {
    // payload 是跨实例共享单例，但阶梯计数在 store 上（多实例输入隔离）
    const a = createEditorStore();
    const b = createEditorStore();
    expect(a.getState().nextPasteOffset()).toBe(16);
    expect(a.getState().nextPasteOffset()).toBe(32);
    // B 的计数不受 A 影响
    expect(b.getState().nextPasteOffset()).toBe(16);
    a.getState().resetPasteCount();
    expect(a.getState().nextPasteOffset()).toBe(16);
    expect(b.getState().nextPasteOffset()).toBe(32);
  });
});
