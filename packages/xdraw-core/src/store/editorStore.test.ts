import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore, HISTORY_LIMIT } from './editorStore';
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

  it('transient 期间 undo/redo 为空操作，endTransient 后恢复', () => {
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: createNode('rect', 0, 0, 'n1') }] });
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: createNode('rect', 5, 5, 'n2') }] });
    s.undo(); // past=[插入n1]，future=[插入n2]
    s.beginTransient('拖动');
    // 拖动中 Ctrl+Z：不得撤销 n1 的插入（否则后续 updateNode 落到不存在的 id 上抛错）
    s.undo();
    let st = useEditorStore.getState();
    expect(st.state.doc.pages[0].nodes['n1']).toBeDefined();
    expect(st.past).toHaveLength(1);
    expect(st.future).toHaveLength(1);
    // redo 同样 no-op
    s.redo();
    st = useEditorStore.getState();
    expect(st.state.doc.pages[0].nodes['n2']).toBeUndefined();
    expect(st.past).toHaveLength(1);
    expect(st.future).toHaveLength(1);
    // 手势结束后恢复可用
    s.endTransient();
    s.undo();
    st = useEditorStore.getState();
    expect(st.state.doc.pages[0].nodes['n1']).toBeUndefined();
    expect(st.past).toHaveLength(0);
    expect(st.future).toHaveLength(2);
  });

  it('history 超 HISTORY_LIMIT 条丢弃最旧', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      useEditorStore.getState().dispatch({
        steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: i } }],
        label: `u${i}`,
      });
    }
    const { past } = useEditorStore.getState();
    expect(past).toHaveLength(HISTORY_LIMIT);
    expect(past[past.length - 1].label).toBe(`u${HISTORY_LIMIT + 4}`);
    // 共 1 + HISTORY_LIMIT + 5 条，裁掉最旧 6 条（插入 + u0..u4），最旧保留 u5
    expect(past[0].label).toBe('u5');
  });

  it('future 同样限 HISTORY_LIMIT 条', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      useEditorStore.getState().dispatch({
        steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: i } }],
        label: `u${i}`,
      });
    }
    for (let i = 0; i < HISTORY_LIMIT; i++) useEditorStore.getState().undo();
    const { past, future } = useEditorStore.getState();
    expect(past).toHaveLength(0);
    expect(future).toHaveLength(HISTORY_LIMIT);
    // redo 栈顶（最新可重做）是最早被撤销的条目
    expect(future[future.length - 1].label).toBe('u5');
  });

  it('history 上限不影响 transient 合并', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    s.beginTransient('拖动');
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 10 } }] });
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 20 } }] });
    s.endTransient();
    const { past } = useEditorStore.getState();
    expect(past).toHaveLength(2);
    expect(past[1].label).toBe('拖动');
  });

  it('snapToGrid 默认开启，setSnapToGrid 切换', () => {
    expect(useEditorStore.getState().snapToGrid).toBe(true);
    useEditorStore.getState().setSnapToGrid(false);
    expect(useEditorStore.getState().snapToGrid).toBe(false);
    useEditorStore.getState().setSnapToGrid(true);
    expect(useEditorStore.getState().snapToGrid).toBe(true);
  });

  it('applyMachineResult 处理 setGuides（含清空）', () => {
    const s = useEditorStore.getState();
    s.applyMachineResult({ setGuides: [{ axis: 'v', pos: 100 }] });
    expect(useEditorStore.getState().guides).toEqual([{ axis: 'v', pos: 100 }]);
    s.applyMachineResult({ setGuides: [] });
    expect(useEditorStore.getState().guides).toEqual([]);
    // 未携带 setGuides 字段时保持原值
    s.applyMachineResult({ setGuides: [{ axis: 'h', pos: 50 }] });
    s.applyMachineResult({});
    expect(useEditorStore.getState().guides).toEqual([{ axis: 'h', pos: 50 }]);
    s.applyMachineResult({ setGuides: [] });
  });

  it('applyMachineResult 处理 setViewport（抓手平移，不入历史）', () => {
    const s = useEditorStore.getState();
    s.applyMachineResult({ setViewport: { x: 100, y: 50, zoom: 2 } });
    expect(useEditorStore.getState().viewport).toEqual({ x: 100, y: 50, zoom: 2 });
    expect(useEditorStore.getState().past).toHaveLength(0);
    // 未携带 setViewport 字段时保持原值
    s.applyMachineResult({});
    expect(useEditorStore.getState().viewport).toEqual({ x: 100, y: 50, zoom: 2 });
    s.applyMachineResult({ setViewport: { x: 0, y: 0, zoom: 1 } });
  });

  it('spaceDown 默认 false，setSpaceDown 切换', () => {
    expect(useEditorStore.getState().spaceDown).toBe(false);
    useEditorStore.getState().setSpaceDown(true);
    expect(useEditorStore.getState().spaceDown).toBe(true);
    useEditorStore.getState().setSpaceDown(false);
    expect(useEditorStore.getState().spaceDown).toBe(false);
  });
});
