// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { db } from './db';
import {
  LAST_SAVE_KEY,
  flushSave,
  loadCurrentDocument,
  scheduleSave,
  validateDoc,
} from './autosave';
import {
  createDocument,
  deleteDocument,
  getCurrentDocId,
  loadDocumentById,
  setCurrentDocId,
} from './documents';
import { createEditorStore } from '@gmi/xdraw-core';
import {
  createDoc,
  createInitialState,
  createNode,
  DOC_VERSION,
  type DiagramDoc,
  type EditorState,
} from '@gmi/xdraw-core/core';

/** scheduleSave 的最小入参：只消费 state.doc（meta.currentPageId 指向默认 doc 的 page，无碍） */
function stateWith(doc: DiagramDoc): EditorState {
  return { ...createInitialState(), doc };
}

function docWithNode(name: string, nodeId: string): DiagramDoc {
  const doc = createDoc(name);
  const page = doc.pages[0];
  const node = createNode('rect', 10, 20, nodeId);
  page.nodes[node.id] = node;
  page.nodeOrder.push(node.id);
  return doc;
}

beforeEach(async () => {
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

describe('replaceDoc（lib store 守卫，保留断言）', () => {
  it('rejects an empty-pages doc without touching state or history', () => {
    const api = createEditorStore();
    const s = api.getState();
    s.dispatch({
      label: 'test',
      steps: [{ kind: 'insertNode', pageId: s.state.doc.pages[0].id, node: createNode('rect', 10, 20, 'a') }],
    });
    const before = api.getState();
    before.replaceDoc({ version: DOC_VERSION, name: 'x', pages: [] });
    const after = api.getState();
    expect(after.state).toBe(before.state);
    expect(after.past.length).toBe(before.past.length);
  });
});

describe('loadCurrentDocument', () => {
  it('库为空返回 null（宿主新建并落库）', async () => {
    expect(await loadCurrentDocument()).toBeNull();
  });

  it('恢复存储文档，返回 { id, doc }', async () => {
    const doc = docWithNode('Stored', 'n1');
    await db.docs.put({ id: 'main', doc, updatedAt: Date.now() });

    const result = await loadCurrentDocument();
    expect(result?.id).toBe('main');
    expect(result?.doc).toEqual(doc);
    expect(getCurrentDocId()).toBe('main');
  });

  it('恢复数据损坏时先备份再回落；无回落返回 null', async () => {
    await db.docs.put({ id: 'main', doc: { garbage: true } as never, updatedAt: 1 });
    expect(await loadCurrentDocument()).toBeNull();
    const backups = await db.docs.where('id').startsWith('main.corrupt.').toArray();
    expect(backups.length).toBe(1);
  });

  it('旧版 main 数据无 meta 时自动补一条', async () => {
    await db.docs.put({ id: 'main', doc: createDoc('Legacy'), updatedAt: 42 });
    const result = await loadCurrentDocument();
    expect(result?.doc.name).toBe('Legacy');
    expect(await db.meta.get('main')).toMatchObject({ id: 'main', name: 'Legacy', updatedAt: 42 });
  });

  it('当前文档被删除后回落到最近的其他文档', async () => {
    const a = await createDocument('A', createDoc('A'));
    const b = await createDocument('B', createDoc('B'));
    await loadDocumentById(b); // 记录 currentDocId = b
    await deleteDocument(b); // 删除当前文档 → currentDocId 回落缺省
    const result = await loadCurrentDocument();
    expect(result?.id).toBe(a);
    expect(result?.doc.name).toBe('A');
    expect(getCurrentDocId()).toBe(a);
  });
});

describe('scheduleSave / flushSave', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('防抖窗口后写入当前文档 id 并同步 meta + LAST_SAVE_KEY', async () => {
    const doc = docWithNode('X', 'a');
    scheduleSave(stateWith(doc));
    await vi.advanceTimersByTimeAsync(799);
    expect(await db.docs.get('main')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    const row = await db.docs.get('main');
    expect(row?.doc).toEqual(doc);
    expect(typeof row?.updatedAt).toBe('number');
    const meta = await db.meta.get('main');
    expect(meta?.name).toBe('X');
    expect(meta?.updatedAt).toBe(row?.updatedAt);
    expect(localStorage.getItem(LAST_SAVE_KEY)).toBe(String(row?.updatedAt));
  });

  it('防抖合并：快速连续变更只写最新 state', async () => {
    scheduleSave(stateWith(docWithNode('D', 'a')));
    await vi.advanceTimersByTimeAsync(400);
    const latest = docWithNode('D', 'a');
    const page = latest.pages[0];
    const b = createNode('rect', 30, 40, 'b');
    page.nodes[b.id] = b;
    page.nodeOrder.push(b.id);
    scheduleSave(stateWith(latest));
    await vi.advanceTimersByTimeAsync(400);
    expect(await db.docs.get('main')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(400);
    const row = await db.docs.get('main');
    expect(Object.keys(row!.doc.pages[0].nodes).sort()).toEqual(['a', 'b']);
  });

  it('切换 currentDocId 后写入新 id，不串档', async () => {
    const a = await createDocument('A', createDoc('A'));
    const b = await createDocument('B', createDoc('B'));
    setCurrentDocId(a);
    scheduleSave(stateWith(docWithNode('A', 'old')));
    await flushSave(); // 旧文档最后一笔编辑落盘到 a
    setCurrentDocId(b);
    scheduleSave(stateWith(docWithNode('B', 'n1')));
    await vi.advanceTimersByTimeAsync(800);
    const rowB = await db.docs.get(b);
    expect(Object.keys(rowB!.doc.pages[0].nodes)).toEqual(['n1']);
    // 旧文档 a 保持 flush 时保存的内容，不被新编辑污染
    const rowA = await db.docs.get(a);
    expect(Object.keys(rowA!.doc.pages[0].nodes)).toEqual(['old']);
  });

  it('flushSave 立即落盘防抖挂起的写入，定时器不再补写', async () => {
    scheduleSave(stateWith(docWithNode('F', 'n1')));
    await flushSave();
    const row = await db.docs.get('main');
    expect(Object.keys(row!.doc.pages[0].nodes)).toEqual(['n1']);
    const updatedAt = row!.updatedAt;
    await vi.advanceTimersByTimeAsync(2000);
    expect((await db.docs.get('main'))!.updatedAt).toBe(updatedAt); // 无第二次写入
  });

  it('flushSave 无 pending 时为 no-op', async () => {
    await flushSave();
    expect(await db.docs.get('main')).toBeUndefined();
  });

  it('删除当前文档前 flush：残留定时器不把旧内容写进回落 id（幽灵复活防护）', async () => {
    const a = await createDocument('A', createDoc('A'));
    setCurrentDocId(a);
    scheduleSave(stateWith(docWithNode('A', 'n1'))); // 防抖窗口内删除当前文档
    await flushSave(); // 调用方（DocDrawer.remove）先冲刷
    await deleteDocument(a);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await db.docs.get(a)).toBeUndefined();
    expect(await db.docs.get('main')).toBeUndefined();
  });

  it('flushSave 等待在途落盘：定时器已触发、put 在途时同样冲刷干净', async () => {
    const a = await createDocument('A', createDoc('A'));
    setCurrentDocId(a);
    scheduleSave(stateWith(docWithNode('A', 'n1')));
    await vi.advanceTimersByTimeAsync(800); // 防抖定时器触发，saveNow 在途
    await flushSave(); // 无 pending 定时器，但必须 await 在途 put
    expect(Object.keys((await db.docs.get(a))!.doc.pages[0].nodes)).toEqual(['n1']);
    await deleteDocument(a);
    expect(await db.docs.get(a)).toBeUndefined();
  });
});
