import { describe, it, expect } from 'vitest';
import { applyTransaction } from './transaction';
import { createInitialState } from './initial';
import { createNode, createEdge, createPage } from '../model/factories';
import { DOC_VERSION } from '../model/migrate';
import { applyPatches } from 'immer';

const s0 = createInitialState();
const pid = s0.meta.currentPageId;

describe('applyTransaction', () => {
  it('insertNode 加入 nodes 与 nodeOrder', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const { state } = applyTransaction(s0, { steps: [{ kind: 'insertNode', pageId: pid, node: n }] });
    expect(state.doc.pages[0].nodes['n1']).toEqual(n);
    expect(state.doc.pages[0].nodeOrder).toContain('n1');
    expect(s0.doc.pages[0].nodes['n1']).toBeUndefined(); // 不可变
  });

  it('updateNode 部分更新', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const { state: s1 } = applyTransaction(s0, { steps: [{ kind: 'insertNode', pageId: pid, node: n }] });
    const { state: s2 } = applyTransaction(s1, { steps: [{ kind: 'updateNode', pageId: pid, id: 'n1', attrs: { x: 50, fill: '#ff0000' } }] });
    expect(s2.doc.pages[0].nodes['n1']).toMatchObject({ x: 50, fill: '#ff0000', y: 0 });
  });

  it('deleteNodes 级联删除关联边并清 selection', () => {
    const a = createNode('rect', 0, 0, 'a'), b = createNode('rect', 200, 0, 'b');
    const e = createEdge({ nodeId: 'a', anchor: 'right' }, { nodeId: 'b', anchor: 'left' }, 'e1');
    const { state: s1 } = applyTransaction(s0, { steps: [
      { kind: 'insertNode', pageId: pid, node: a }, { kind: 'insertNode', pageId: pid, node: b },
      { kind: 'insertEdge', pageId: pid, edge: e },
      { kind: 'setSelection', selection: { nodeIds: ['a'], edgeIds: ['e1'] } },
    ]});
    const { state: s2 } = applyTransaction(s1, { steps: [{ kind: 'deleteNodes', pageId: pid, ids: ['a'] }] });
    const p = s2.doc.pages[0];
    expect(p.nodes['a']).toBeUndefined();
    expect(p.edges['e1']).toBeUndefined();
    expect(s2.selection).toEqual({ nodeIds: [], edgeIds: [] });
  });

  it('inversePatches 可完整还原', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const { state: s1, inversePatches } = applyTransaction(s0, { steps: [{ kind: 'insertNode', pageId: pid, node: n }] });
    expect(applyPatches(s1, inversePatches)).toEqual(s0);
  });

  it('deletePage 拒绝删除最后一页', () => {
    const { state } = applyTransaction(s0, { steps: [{ kind: 'deletePage', pageId: pid }] });
    expect(state.doc.pages).toHaveLength(1);
    const p2 = createPage('P2', 'p2');
    const { state: s2 } = applyTransaction(state, { steps: [{ kind: 'addPage', page: p2 }] });
    const { state: s3 } = applyTransaction(s2, { steps: [{ kind: 'deletePage', pageId: 'p2' }] });
    expect(s3.doc.pages).toHaveLength(1);
  });

  it('deletePage 删除当前页时切到首页并清空 selection', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const { state: s1 } = applyTransaction(s0, { steps: [
      { kind: 'addPage', page: createPage('P2', 'p2') },
      { kind: 'insertNode', pageId: pid, node: n },
      { kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } },
    ]});
    const { state: s2 } = applyTransaction(s1, { steps: [{ kind: 'deletePage', pageId: pid }] });
    expect(s2.doc.pages).toHaveLength(1);
    expect(s2.meta.currentPageId).toBe('p2');
    expect(s2.selection).toEqual({ nodeIds: [], edgeIds: [] });
  });

  it('deletePage 删除非当前页时保留 selection', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const { state: s1 } = applyTransaction(s0, { steps: [
      { kind: 'addPage', page: createPage('P2', 'p2') },
      { kind: 'insertNode', pageId: pid, node: n },
      { kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } },
    ]});
    const { state: s2 } = applyTransaction(s1, { steps: [{ kind: 'deletePage', pageId: 'p2' }] });
    expect(s2.meta.currentPageId).toBe(pid);
    expect(s2.selection).toEqual({ nodeIds: ['n1'], edgeIds: [] });
  });

  it('loadDoc 替换整个文档并重置当前页与 selection，且可撤销还原', () => {
    const n = createNode('rect', 0, 0, 'n1');
    const { state: s1 } = applyTransaction(s0, { steps: [
      { kind: 'insertNode', pageId: pid, node: n },
      { kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } },
    ]});
    const doc = { version: DOC_VERSION, name: '导入文档', pages: [createPage('Imported', 'imp1')] };
    const { state: s2, inversePatches } = applyTransaction(s1, { steps: [{ kind: 'loadDoc', doc }] });
    expect(s2.doc).toEqual(doc);
    expect(s2.meta.currentPageId).toBe('imp1');
    expect(s2.selection).toEqual({ nodeIds: [], edgeIds: [] });
    expect(applyPatches(s2, inversePatches)).toEqual(s1); // 导入进历史，可撤销
  });

  it('loadDoc 拒绝空 pages', () => {
    const { state, patches } = applyTransaction(s0, { steps: [{ kind: 'loadDoc', doc: { version: DOC_VERSION, name: 'x', pages: [] } }] });
    expect(state).toEqual(s0);
    expect(patches).toHaveLength(0);
  });

  it('renameDoc 修改文档名且可撤销还原', () => {
    const { state: s1, inversePatches } = applyTransaction(s0, { steps: [{ kind: 'renameDoc', name: '新名字' }] });
    expect(s1.doc.name).toBe('新名字');
    expect(s0.doc.name).not.toBe('新名字'); // 不可变
    expect(s1.doc.pages).toBe(s0.doc.pages); // 页面结构不动
    expect(applyPatches(s1, inversePatches)).toEqual(s0);
  });

  it('reorderPages 移动页面到目标下标且可撤销还原', () => {
    const { state: s1 } = applyTransaction(s0, { steps: [
      { kind: 'addPage', page: createPage('P2', 'p2') },
      { kind: 'addPage', page: createPage('P3', 'p3') },
    ]});
    expect(s1.doc.pages.map((p) => p.id)).toEqual([pid, 'p2', 'p3']);
    const { state: s2, inversePatches } = applyTransaction(s1, { steps: [{ kind: 'reorderPages', pageId: pid, toIndex: 2 }] });
    expect(s2.doc.pages.map((p) => p.id)).toEqual(['p2', 'p3', pid]);
    // 页面内容原样随行（同一引用），仅顺序变化
    expect(s2.doc.pages[2]).toBe(s1.doc.pages[0]);
    expect(applyPatches(s2, inversePatches)).toEqual(s1); // 撤销恢复顺序
  });

  it('reorderPages 前移：toIndex 为移除后数组的插入下标', () => {
    const { state: s1 } = applyTransaction(s0, { steps: [
      { kind: 'addPage', page: createPage('P2', 'p2') },
      { kind: 'addPage', page: createPage('P3', 'p3') },
    ]});
    const { state: s2 } = applyTransaction(s1, { steps: [{ kind: 'reorderPages', pageId: 'p3', toIndex: 0 }] });
    expect(s2.doc.pages.map((p) => p.id)).toEqual(['p3', pid, 'p2']);
  });

  it('reorderPages 钳位越界下标；未知 pageId / 原位移动均不产生 patches', () => {
    const { state: s1 } = applyTransaction(s0, { steps: [{ kind: 'addPage', page: createPage('P2', 'p2') }] });
    const clamped = applyTransaction(s1, { steps: [{ kind: 'reorderPages', pageId: 'p2', toIndex: 99 }] });
    expect(clamped.state.doc.pages.map((p) => p.id)).toEqual([pid, 'p2']);
    const negative = applyTransaction(s1, { steps: [{ kind: 'reorderPages', pageId: 'p2', toIndex: -5 }] });
    expect(negative.state.doc.pages.map((p) => p.id)).toEqual(['p2', pid]);
    const unknown = applyTransaction(s1, { steps: [{ kind: 'reorderPages', pageId: 'nope', toIndex: 0 }] });
    expect(unknown.patches).toHaveLength(0);
    const same = applyTransaction(s1, { steps: [{ kind: 'reorderPages', pageId: 'p2', toIndex: 1 }] });
    expect(same.patches).toHaveLength(0);
  });

  describe('moveNodes', () => {
    // nodeOrder: ['a','b','c','d']
    const s1 = (() => {
      let st = s0;
      for (const id of ['a', 'b', 'c', 'd']) {
        st = applyTransaction(st, { steps: [{ kind: 'insertNode', pageId: pid, node: createNode('rect', 0, 0, id) }] }).state;
      }
      return st;
    })();
    const order = (st: typeof s1) => st.doc.pages[0].nodeOrder;

    it('移到顶/底/中间：toIndex 为移除后数组的插入下标', () => {
      const top = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['c'], toIndex: 0 }] });
      expect(order(top.state)).toEqual(['c', 'a', 'b', 'd']);
      const bottom = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['a'], toIndex: 3 }] });
      expect(order(bottom.state)).toEqual(['b', 'c', 'd', 'a']);
      const mid = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['a'], toIndex: 2 }] });
      expect(order(mid.state)).toEqual(['b', 'c', 'a', 'd']);
    });

    it('多选保序：picked 按当前 nodeOrder 相对顺序（而非 ids 入参顺序）', () => {
      const { state } = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['d', 'b'], toIndex: 0 }] });
      expect(order(state)).toEqual(['b', 'd', 'a', 'c']);
    });

    it('钳位越界下标（负/超长）', () => {
      const neg = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['c'], toIndex: -5 }] });
      expect(order(neg.state)).toEqual(['c', 'a', 'b', 'd']);
      const over = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['a'], toIndex: 99 }] });
      expect(order(over.state)).toEqual(['b', 'c', 'd', 'a']);
    });

    it('未知 id 忽略；全部未知或原位移动均零 patches（不进历史）', () => {
      const mixed = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['ghost', 'c'], toIndex: 0 }] });
      expect(order(mixed.state)).toEqual(['c', 'a', 'b', 'd']);
      const allUnknown = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['ghost'], toIndex: 0 }] });
      expect(allUnknown.patches).toHaveLength(0);
      const same = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['b'], toIndex: 1 }] });
      expect(order(same.state)).toEqual(['a', 'b', 'c', 'd']);
      expect(same.patches).toHaveLength(0);
    });

    it('undo/redo：inversePatches 完整还原 z 序', () => {
      const { state: s2, inversePatches } = applyTransaction(s1, { steps: [{ kind: 'moveNodes', pageId: pid, ids: ['b', 'd'], toIndex: 0 }] });
      expect(order(s2)).toEqual(['b', 'd', 'a', 'c']);
      expect(applyPatches(s2, inversePatches)).toEqual(s1);
    });
  });
});
