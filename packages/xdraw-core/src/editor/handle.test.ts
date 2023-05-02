// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { createHandle } from './handle';
import { createEditorStore } from '../store/editorStore';
import { createNode } from '../core/model/factories';
import type { DiagramDoc } from '../core/model/types';
import { currentPage } from '../core/state/initial';
import { exportJSON } from '../persistence/export';

describe('createHandle（store api 薄封装）', () => {
  it('暴露过渡 api 字段（Task 8 收窄时决定去留）', () => {
    const api = createEditorStore();
    expect(createHandle(api).api).toBe(api);
  });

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
});
