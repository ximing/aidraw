import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from './editorStore';
import { createNode } from '../core/model/factories';
import { createInitialState } from '../core/state/initial';

const pid = () => useEditorStore.getState().state.meta.currentPageId;
const reset = () => useEditorStore.setState({ state: createInitialState(), past: [], future: [], transient: null });

describe('editorStore', () => {
  beforeEach(reset);

  it('dispatch 入历史，undo/redo 往返', () => {
    const n = createNode('rect', 0, 0, 'n1');
    useEditorStore.getState().dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']).toBeDefined();
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']).toBeUndefined();
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']).toBeDefined();
  });

  it('addToHistory:false 不入历史', () => {
    useEditorStore.getState().dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['x'], edgeIds: [] } }], addToHistory: false });
    expect(useEditorStore.getState().past).toHaveLength(0);
  });

  it('transient 期间多次 dispatch 合并为单条历史', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }] });
    s.beginTransient('移动');
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 10 } }] });
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 20 } }] });
    s.endTransient();
    expect(useEditorStore.getState().past).toHaveLength(2);
    useEditorStore.getState().undo(); // 撤销整个移动
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']!.x).toBe(0);
  });

  it('beginTransient 时已有未提交 transient：先提交再开新段（跨字段点击不丢历史）', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }] });
    s.beginTransient('修改属性');
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 10 } }] });
    s.beginTransient('修改属性'); // 模拟直接点击另一字段：应先把 x=10 提交进 past
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { y: 20 } }] });
    s.endTransient();
    expect(useEditorStore.getState().past).toHaveLength(3); // 插入 + x + y
    useEditorStore.getState().undo(); // 撤销 y=20
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']!.y).toBe(0);
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']!.x).toBe(10);
    useEditorStore.getState().undo(); // 撤销 x=10
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']!.x).toBe(0);
    useEditorStore.getState().undo(); // 撤销插入
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']).toBeUndefined();
  });

  it('新 dispatch 清空 future', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }] });
    s.undo();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: createNode('rect', 5, 5, 'n2') }] });
    expect(useEditorStore.getState().future).toHaveLength(0);
  });
});
