// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { createHandle } from './handle';
import { createEditorStore } from '../store/editorStore';
import { createNode } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { DiagramDoc } from '../core/model/types';
import { currentPage } from '../core/state/initial';
import { exportJSON } from '../persistence/export';

describe('createHandle（store api 薄封装）', () => {
  it('getState 返回 EditorState（store.state）', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    expect(h.getState()).toBe(api.getState().state);
  });

  it('dispatch 走 store.dispatch 并进历史', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    const pageId = h.getState().meta.currentPageId;
    h.dispatch({ steps: [{ kind: 'insertNode', pageId, node: createNode('rect', 0, 0, 'n1') }], label: '插入' });
    expect(Object.keys(currentPage(h.getState()).nodes)).toHaveLength(1);
    expect(api.getState().past).toHaveLength(1);
  });

  it('undo/redo 转发 store', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    const pageId = h.getState().meta.currentPageId;
    h.dispatch({ steps: [{ kind: 'insertNode', pageId, node: createNode('rect', 0, 0, 'n1') }], label: '插入' });
    h.undo();
    expect(Object.keys(currentPage(h.getState()).nodes)).toHaveLength(0);
    h.redo();
    expect(Object.keys(currentPage(h.getState()).nodes)).toHaveLength(1);
  });

  it('loadDoc 走 replaceDoc：整文档替换且历史重置', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    const pageId = h.getState().meta.currentPageId;
    h.dispatch({ steps: [{ kind: 'insertNode', pageId, node: createNode('rect', 0, 0, 'n1') }], label: '插入' });
    const doc = JSON.parse(h.exportJSON()) as DiagramDoc;
    doc.name = 'loaded';
    h.loadDoc(doc);
    expect(api.getState().past).toHaveLength(0);
    expect(h.getState().doc.name).toBe('loaded');
  });

  it('loadDoc 传入 v1 旧 schema 文档后经 migrateDoc 迁移到当前 DOC_VERSION', () => {
    const h = createHandle(createEditorStore());
    // v1：version=1；节点缺 rotation/textAlign/textStyles，边缺 waypoints/lineStyle/dash/arrowStart
    const v1 = {
      version: 1,
      name: '旧文档',
      pages: [{
        id: 'p1', name: 'Page 1',
        nodes: {
          n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 100, height: 60, fill: '#fff',
            stroke: '#000', strokeWidth: 2, text: '', fontSize: 14, groupId: null },
        },
        edges: {
          e1: { id: 'e1', source: { nodeId: 'n1', anchor: 'e' }, target: { nodeId: 'n1', anchor: 'w' },
            stroke: '#1e1e1e', strokeWidth: 2, arrowEnd: true, label: '' },
        },
        nodeOrder: ['n1'], edgeOrder: ['e1'],
      }],
    } as unknown as DiagramDoc;
    h.loadDoc(v1);
    const doc = h.getState().doc;
    expect(doc.version).toBe(DOC_VERSION);
    expect(doc.name).toBe('旧文档');
    expect(doc.pages[0].nodes['n1']!.rotation).toBe(0);
    expect(doc.pages[0].nodes['n1']!.textAlign).toBe('center');
    expect(doc.pages[0].nodes['n1']!.textStyles).toEqual([]);
    expect(doc.pages[0].edges['e1']!.waypoints).toEqual([]);
    expect(doc.pages[0].edges['e1']!.lineStyle).toBe('orthogonal');
    expect(h.getState().meta.currentPageId).toBe('p1');
  });

  it('exportJSON 与 persistence.exportJSON 输出一致', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    expect(h.exportJSON()).toBe(exportJSON(api.getState().state.doc));
  });

  it('exportSVG 输出当前页 svg 字符串', () => {
    const h = createHandle(createEditorStore());
    const svg = h.exportSVG();
    expect(svg).toContain('<svg');
  });

  it('subscribe 以 EditorState 回调并可退订', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    const seen: string[] = [];
    const off = h.subscribe((s) => seen.push(s.doc.name));
    api.getState().dispatch({ steps: [{ kind: 'renameDoc', name: '新名' }], label: '重命名' });
    expect(seen).toEqual(['新名']);
    off();
    api.getState().dispatch({ steps: [{ kind: 'renameDoc', name: '再改' }], label: '重命名' });
    expect(seen).toEqual(['新名']);
  });

  it('getViewport/getTool/getSpaceDown 读 store 轻量字段（替代已删除的 api 直取）', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    expect(h.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(h.getTool()).toEqual({ name: 'idle' });
    expect(h.getSpaceDown()).toBe(false);
    api.getState().setViewport({ x: 10, y: 20, zoom: 2 });
    api.getState().setSpaceDown(true);
    expect(h.getViewport()).toEqual({ x: 10, y: 20, zoom: 2 });
    expect(h.getSpaceDown()).toBe(true);
  });

  it('getHistory 返回 past/future 标签与 transient 挂起标记', () => {
    const api = createEditorStore();
    const h = createHandle(api);
    expect(h.getHistory()).toEqual({ past: [], future: [], transient: false });
    h.dispatch({
      steps: [{ kind: 'insertNode', pageId: h.getState().meta.currentPageId, node: createNode('rect', 0, 0, 'n1') }],
      label: '插入',
    });
    expect(h.getHistory()).toEqual({ past: ['插入'], future: [], transient: false });
    h.undo();
    expect(h.getHistory()).toEqual({ past: [], future: ['插入'], transient: false });
    api.getState().beginTransient('拖动');
    expect(h.getHistory().transient).toBe(true);
    api.getState().endTransient();
    expect(h.getHistory().transient).toBe(false);
  });
});
