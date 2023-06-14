import { describe, it, expect, beforeEach } from 'vitest';
import { createEditorStore, HISTORY_LIMIT, type EditorStoreApi } from './editorStore';
import { handlePointerMove, handlePointerUp } from '../interactions/machine';
import { createDoc, createNode } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { DiagramDoc } from '../core/model/types';
import { currentPage } from '../core/state/initial';

let store: EditorStoreApi;
const pid = () => store.getState().state.meta.currentPageId;

describe('editorStore', () => {
  beforeEach(() => {
    store = createEditorStore(); // 每用例新 store 实例（替代原单例复位）
  });

  it('initialDoc 构造：meta.currentPageId 对齐 doc.pages[0]，currentPage 不 throw', () => {
    const doc = createDoc('seeded');
    const s = createEditorStore(doc);
    expect(s.getState().state.doc).toBe(doc);
    expect(currentPage(s.getState().state)).toBe(doc.pages[0]);
  });

  it('initialDoc 为 v1 旧 schema 时经 migrateDoc 迁移到当前 DOC_VERSION', () => {
    const v1 = {
      version: 1,
      name: '旧文档',
      pages: [{
        id: 'p1', name: 'Page 1',
        nodes: {
          n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 100, height: 60, fill: '#fff',
            stroke: '#000', strokeWidth: 2, text: '', fontSize: 14, groupId: null },
        },
        edges: {},
        nodeOrder: ['n1'], edgeOrder: [],
      }],
    } as unknown as DiagramDoc;
    const s = createEditorStore(v1);
    const doc = s.getState().state.doc;
    expect(doc.version).toBe(DOC_VERSION);
    expect(doc.pages[0].nodes['n1']!.rotation).toBe(0);
    expect(doc.pages[0].nodes['n1']!.textAlign).toBe('center');
    expect(doc.pages[0].nodes['n1']!.textStyles).toEqual([]);
    expect(s.getState().state.meta.currentPageId).toBe('p1');
    expect(currentPage(s.getState().state)).toBe(doc.pages[0]);
  });

  it('initialDoc 为空 pages 数组时回退 createInitialState() 缺省 doc（不抛错）', () => {
    const empty = { version: DOC_VERSION, name: '空文档', pages: [] } as unknown as DiagramDoc;
    const s = createEditorStore(empty);
    const doc = s.getState().state.doc;
    expect(doc).not.toBe(empty);
    expect(doc.pages.length).toBeGreaterThan(0);
    expect(s.getState().state.meta.currentPageId).toBe(doc.pages[0].id);
    expect(currentPage(s.getState().state)).toBe(doc.pages[0]);
  });

  it('dispatch 入历史，undo/redo 往返', () => {
    const n = createNode('rect', 0, 0, 'n1');
    store.getState().dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    expect(store.getState().state.doc.pages[0].nodes['n1']).toBeDefined();
    store.getState().undo();
    expect(store.getState().state.doc.pages[0].nodes['n1']).toBeUndefined();
    store.getState().redo();
    expect(store.getState().state.doc.pages[0].nodes['n1']).toBeDefined();
  });

  it('addToHistory:false 不入历史', () => {
    store.getState().dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['x'], edgeIds: [] } }], addToHistory: false });
    expect(store.getState().past).toHaveLength(0);
  });

  it('transient 期间多次 dispatch 合并为单条历史', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = store.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }] });
    s.beginTransient('移动');
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 10 } }] });
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 20 } }] });
    s.endTransient();
    expect(store.getState().past).toHaveLength(2);
    store.getState().undo(); // 撤销整个移动
    expect(store.getState().state.doc.pages[0].nodes['n1']!.x).toBe(0);
  });

  it('beginTransient 时已有未提交 transient：先提交再开新段（跨字段点击不丢历史）', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = store.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }] });
    s.beginTransient('修改属性');
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 10 } }] });
    s.beginTransient('修改属性'); // 模拟直接点击另一字段：应先把 x=10 提交进 past
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { y: 20 } }] });
    s.endTransient();
    expect(store.getState().past).toHaveLength(3); // 插入 + x + y
    store.getState().undo(); // 撤销 y=20
    expect(store.getState().state.doc.pages[0].nodes['n1']!.y).toBe(0);
    expect(store.getState().state.doc.pages[0].nodes['n1']!.x).toBe(10);
    store.getState().undo(); // 撤销 x=10
    expect(store.getState().state.doc.pages[0].nodes['n1']!.x).toBe(0);
    store.getState().undo(); // 撤销插入
    expect(store.getState().state.doc.pages[0].nodes['n1']).toBeUndefined();
  });

  it('新 dispatch 清空 future', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = store.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }] });
    s.undo();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: createNode('rect', 5, 5, 'n2') }] });
    expect(store.getState().future).toHaveLength(0);
  });

  it('transient 期间 undo/redo 为空操作，endTransient 后恢复', () => {
    const s = store.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: createNode('rect', 0, 0, 'n1') }] });
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: createNode('rect', 5, 5, 'n2') }] });
    s.undo(); // past=[插入n1]，future=[插入n2]
    s.beginTransient('拖动');
    // 拖动中 Ctrl+Z：不得撤销 n1 的插入（否则后续 updateNode 落到不存在的 id 上抛错）
    s.undo();
    let st = store.getState();
    expect(st.state.doc.pages[0].nodes['n1']).toBeDefined();
    expect(st.past).toHaveLength(1);
    expect(st.future).toHaveLength(1);
    // redo 同样 no-op
    s.redo();
    st = store.getState();
    expect(st.state.doc.pages[0].nodes['n2']).toBeUndefined();
    expect(st.past).toHaveLength(1);
    expect(st.future).toHaveLength(1);
    // 手势结束后恢复可用
    s.endTransient();
    s.undo();
    st = store.getState();
    expect(st.state.doc.pages[0].nodes['n1']).toBeUndefined();
    expect(st.past).toHaveLength(0);
    expect(st.future).toHaveLength(2);
  });

  it('history 超 HISTORY_LIMIT 条丢弃最旧', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = store.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      store.getState().dispatch({
        steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: i } }],
        label: `u${i}`,
      });
    }
    const { past } = store.getState();
    expect(past).toHaveLength(HISTORY_LIMIT);
    expect(past[past.length - 1].label).toBe(`u${HISTORY_LIMIT + 4}`);
    // 共 1 + HISTORY_LIMIT + 5 条，裁掉最旧 6 条（插入 + u0..u4），最旧保留 u5
    expect(past[0].label).toBe('u5');
  });

  it('future 同样限 HISTORY_LIMIT 条', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = store.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      store.getState().dispatch({
        steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: i } }],
        label: `u${i}`,
      });
    }
    for (let i = 0; i < HISTORY_LIMIT; i++) store.getState().undo();
    const { past, future } = store.getState();
    expect(past).toHaveLength(0);
    expect(future).toHaveLength(HISTORY_LIMIT);
    // redo 栈顶（最新可重做）是最早被撤销的条目
    expect(future[future.length - 1].label).toBe('u5');
  });

  it('history 上限不影响 transient 合并', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const s = store.getState();
    s.dispatch({ steps: [{ kind: 'insertNode', pageId: pid(), node: n }], label: '插入' });
    s.beginTransient('拖动');
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 10 } }] });
    s.dispatch({ steps: [{ kind: 'updateNode', pageId: pid(), id: 'n1', attrs: { x: 20 } }] });
    s.endTransient();
    const { past } = store.getState();
    expect(past).toHaveLength(2);
    expect(past[1].label).toBe('拖动');
  });

  it('snapToGrid 默认开启，setSnapToGrid 切换', () => {
    expect(store.getState().snapToGrid).toBe(true);
    store.getState().setSnapToGrid(false);
    expect(store.getState().snapToGrid).toBe(false);
    store.getState().setSnapToGrid(true);
    expect(store.getState().snapToGrid).toBe(true);
  });

  it('guidesEnabled 默认开启，setGuidesEnabled 切换', () => {
    expect(store.getState().guidesEnabled).toBe(true);
    store.getState().setGuidesEnabled(false);
    expect(store.getState().guidesEnabled).toBe(false);
    store.getState().setGuidesEnabled(true);
    expect(store.getState().guidesEnabled).toBe(true);
  });

  it('applyMachineResult 处理 setGuides（含清空）', () => {
    const s = store.getState();
    s.applyMachineResult({ setGuides: [{ axis: 'v', pos: 100, kind: 'align' }] });
    expect(store.getState().guides).toEqual([{ axis: 'v', pos: 100, kind: 'align' }]);
    s.applyMachineResult({ setGuides: [] });
    expect(store.getState().guides).toEqual([]);
    // 未携带 setGuides 字段时保持原值
    s.applyMachineResult({ setGuides: [{ axis: 'h', pos: 50, kind: 'align' }] });
    s.applyMachineResult({});
    expect(store.getState().guides).toEqual([{ axis: 'h', pos: 50, kind: 'align' }]);
    s.applyMachineResult({ setGuides: [] });
  });

  it('等间距吸附拖动全链路：applyMachineResult 落点 + guides 旁路 + undo 还原', () => {
    const doc = createDoc('spacing');
    const page = doc.pages[0]!;
    // n1 x:0..120，n2 x:300..420（间隙 180），拖 n3 入等分点 150
    for (const n of [createNode('rect', 0, 0, 'n1'), createNode('rect', 300, 0, 'n2'), createNode('rect', 0, 400, 'n3')]) {
      page.nodes[n.id] = n;
      page.nodeOrder.push(n.id);
    }
    const s = createEditorStore(doc);
    const ctx = () => {
      const st = s.getState();
      return { state: st.state, tool: st.tool, snapToGrid: st.snapToGrid, guidesEnabled: st.guidesEnabled };
    };
    const onCanvas = { kind: 'canvas' } as const;
    // 直接进入 moving（等价于 down + 超过 MOVE_THRESHOLD 后的迁移），dx=153 → 等分点吸附到 150
    s.getState().applyMachineResult({
      tool: { name: 'moving', startWorld: { x: 0, y: 0 }, originals: { n3: { x: 0, y: 400 } } },
      beginTransient: '移动',
    });
    s.getState().applyMachineResult(
      handlePointerMove(ctx(), { world: { x: 153, y: 0 }, shiftKey: false, target: onCanvas }),
    );
    expect(s.getState().state.doc.pages[0]!.nodes['n3']).toMatchObject({ x: 150, y: 400 });
    expect(s.getState().guides).toEqual([
      { axis: 'v', kind: 'spacing', pos: 440, from: 120, to: 150, gap: 30 },
      { axis: 'v', kind: 'spacing', pos: 440, from: 270, to: 300, gap: 30 },
    ]);
    // 抬起：结束 transient 并清空 guides；undo 撤销整个移动回到原点
    s.getState().applyMachineResult(
      handlePointerUp(ctx(), { world: { x: 153, y: 0 }, shiftKey: false, target: onCanvas }),
    );
    expect(s.getState().guides).toEqual([]);
    expect(s.getState().past).toHaveLength(1);
    s.getState().undo();
    expect(s.getState().state.doc.pages[0]!.nodes['n3']).toMatchObject({ x: 0, y: 400 });
  });

  it('applyMachineResult 处理 setViewport（抓手平移，不入历史）', () => {
    const s = store.getState();
    s.applyMachineResult({ setViewport: { x: 100, y: 50, zoom: 2 } });
    expect(store.getState().viewport).toEqual({ x: 100, y: 50, zoom: 2 });
    expect(store.getState().past).toHaveLength(0);
    // 未携带 setViewport 字段时保持原值
    s.applyMachineResult({});
    expect(store.getState().viewport).toEqual({ x: 100, y: 50, zoom: 2 });
    s.applyMachineResult({ setViewport: { x: 0, y: 0, zoom: 1 } });
  });

  it('spaceDown 默认 false，setSpaceDown 切换', () => {
    expect(store.getState().spaceDown).toBe(false);
    store.getState().setSpaceDown(true);
    expect(store.getState().spaceDown).toBe(true);
    store.getState().setSpaceDown(false);
    expect(store.getState().spaceDown).toBe(false);
  });
});
