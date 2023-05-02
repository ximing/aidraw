// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { db } from './db';
import { loadDocument, startAutosave, validateDoc } from './autosave';
import { createDocument, deleteDocument, openDocument } from './documents';
import { useEditorStore } from '@gmi/xdraw-core/store/editorStore';
import { createInitialState } from '@gmi/xdraw-core/core/state/initial';
import { createDoc, createNode } from '@gmi/xdraw-core/core/model/factories';
import { DOC_VERSION } from '@gmi/xdraw-core/core/model/migrate';
import type { DiagramDoc } from '@gmi/xdraw-core/core/model/types';

function resetStore(): void {
  useEditorStore.setState({ state: createInitialState(), past: [], future: [], transient: null });
}

function currentDoc(): DiagramDoc {
  return useEditorStore.getState().state.doc;
}

function insertTestNode(id: string): void {
  const s = useEditorStore.getState();
  s.dispatch({
    label: 'test',
    steps: [{ kind: 'insertNode', pageId: s.state.doc.pages[0].id, node: createNode('rect', 10, 20, id) }],
  });
}

beforeEach(async () => {
  resetStore();
  localStorage.clear();
  await db.docs.clear();
  await db.meta.clear();
});

describe('validateDoc', () => {
  it('returns a fresh validated doc for a valid structure', () => {
    const doc = createDoc();
    const v = validateDoc(JSON.parse(JSON.stringify(doc)));
    expect(v).toEqual(doc);
    expect(v).not.toBe(doc);
  });

  it('returns null for invalid structures', () => {
    expect(validateDoc({ pages: [] })).toBeNull();
    expect(validateDoc({ garbage: true })).toBeNull();
    expect(validateDoc(undefined)).toBeNull();
    expect(validateDoc('x')).toBeNull();
  });
});

describe('replaceDoc', () => {
  it('rejects an empty-pages doc without touching state or history', () => {
    insertTestNode('a');
    const before = useEditorStore.getState();
    before.replaceDoc({ version: DOC_VERSION, name: 'x', pages: [] });
    const after = useEditorStore.getState();
    expect(after.state).toBe(before.state);
    expect(after.past.length).toBe(before.past.length);
  });
});

describe('loadDocument', () => {
  it('is a no-op when the db is empty', async () => {
    const before = currentDoc();
    await loadDocument();
    expect(currentDoc()).toBe(before);
  });

  it('restores a stored doc and resets history/selection', async () => {
    const doc = createDoc();
    const page = doc.pages[0];
    const node = createNode('rect', 1, 2, 'n1');
    page.nodes[node.id] = node;
    page.nodeOrder.push(node.id);
    await db.docs.put({ id: 'main', doc, updatedAt: Date.now() });

    insertTestNode('tmp'); // pollute history + doc
    expect(useEditorStore.getState().past.length).toBeGreaterThan(0);

    await loadDocument();
    const s = useEditorStore.getState();
    expect(s.state.doc).toEqual(doc);
    expect(s.state.meta.currentPageId).toBe(doc.pages[0].id);
    expect(s.state.selection).toEqual({ nodeIds: [], edgeIds: [] });
    expect(s.past).toEqual([]);
    expect(s.future).toEqual([]);
  });

  it('ignores a corrupt stored doc', async () => {
    await db.docs.put({ id: 'main', doc: { garbage: true } as unknown as DiagramDoc, updatedAt: Date.now() });
    const before = currentDoc();
    await loadDocument();
    expect(currentDoc()).toBe(before);
  });

  it('恢复数据损坏时先备份再拒绝恢复', async () => {
    await db.docs.put({ id: 'main', doc: { garbage: true } as never, updatedAt: 1 });
    await loadDocument();
    const backups = await db.docs.where('id').startsWith('main.corrupt.').toArray();
    expect(backups.length).toBe(1);
  });
});

describe('startAutosave', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves the doc after the debounce delay', async () => {
    const stop = startAutosave();
    try {
      insertTestNode('a');
      await vi.advanceTimersByTimeAsync(799);
      expect(await db.docs.get('main')).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      const row = await db.docs.get('main');
      expect(row?.doc).toEqual(currentDoc());
      expect(typeof row?.updatedAt).toBe('number');
    } finally {
      stop();
    }
  });

  it('debounces rapid changes, saving only the latest state', async () => {
    const stop = startAutosave();
    try {
      insertTestNode('a');
      await vi.advanceTimersByTimeAsync(400);
      insertTestNode('b');
      await vi.advanceTimersByTimeAsync(400);
      expect(await db.docs.get('main')).toBeUndefined();
      await vi.advanceTimersByTimeAsync(400);
      const row = await db.docs.get('main');
      expect(Object.keys(row!.doc.pages[0].nodes).sort()).toEqual(['a', 'b']);
    } finally {
      stop();
    }
  });

  it('does not save when the doc is unchanged', async () => {
    const stop = startAutosave();
    try {
      useEditorStore.getState().setViewport({ x: 1, y: 2, zoom: 2 });
      await vi.advanceTimersByTimeAsync(2000);
      expect(await db.docs.get('main')).toBeUndefined();
    } finally {
      stop();
    }
  });

  it('写入当前文档 id 并同步 meta', async () => {
    const id = await createDocument('Doc X', createDoc('Doc X'));
    await openDocument(id);
    const stop = startAutosave();
    try {
      insertTestNode('a');
      await vi.advanceTimersByTimeAsync(800);
      const row = await db.docs.get(id);
      expect(row?.doc).toEqual(currentDoc());
      expect(await db.docs.get('main')).toBeUndefined();
      const meta = await db.meta.get(id);
      expect(meta?.name).toBe(currentDoc().name);
      expect(meta?.updatedAt).toBe(row?.updatedAt);
    } finally {
      stop();
    }
  });

  it('切换文档后写入新 id，不串档', async () => {
    const a = await createDocument('A', createDoc('A'));
    const b = await createDocument('B', createDoc('B'));
    await openDocument(a);
    const stop = startAutosave();
    try {
      await openDocument(b);
      insertTestNode('n1');
      await vi.advanceTimersByTimeAsync(800);
      const rowB = await db.docs.get(b);
      expect(Object.keys(rowB!.doc.pages[0].nodes)).toEqual(['n1']);
      // 旧文档 a 保持 openDocument 时保存的内容，不被新编辑污染
      const rowA = await db.docs.get(a);
      expect(Object.keys(rowA!.doc.pages[0].nodes)).toEqual([]);
    } finally {
      stop();
    }
  });

  it('openDocument 前 flush 防抖挂起的写入，旧文档最后一笔编辑不丢', async () => {
    const a = await createDocument('A', createDoc('A'));
    const b = await createDocument('B', createDoc('B'));
    await openDocument(a);
    const stop = startAutosave();
    try {
      insertTestNode('n1'); // 800ms 防抖窗口内
      await openDocument(b); // 切换前必须先把 n1 落盘到 a
      const rowA = await db.docs.get(a);
      expect(Object.keys(rowA!.doc.pages[0].nodes)).toEqual(['n1']);
      // 切换后定时器不再补写 a（flush 已取消 pending）
      await vi.advanceTimersByTimeAsync(2000);
      expect(Object.keys((await db.docs.get(a))!.doc.pages[0].nodes)).toEqual(['n1']);
    } finally {
      stop();
    }
  });

  it('删除当前文档后 pending 定时器不把旧内容写进 main（幽灵复活）', async () => {
    const a = await createDocument('A', createDoc('A'));
    await openDocument(a);
    const stop = startAutosave();
    try {
      insertTestNode('n1'); // 防抖窗口内删除当前文档
      await deleteDocument(a);
      await vi.advanceTimersByTimeAsync(2000);
      expect(await db.docs.get(a)).toBeUndefined();
      expect(await db.docs.get('main')).toBeUndefined();
    } finally {
      stop();
    }
  });
});
