// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import {
  createDocument,
  listDocuments,
  renameDocument,
  deleteDocument,
  openDocument,
  getCurrentDocId,
} from './documents';
import { loadDocument } from './autosave';
import { createEditorStore, createDoc, type EditorStoreApi } from '@gmi/xdraw-core';

let api: EditorStoreApi;

beforeEach(async () => {
  api = createEditorStore(); // 每用例新 store 实例（替代原单例复位）
  localStorage.clear();
  await db.docs.clear();
  await db.meta.clear();
});

describe('documents', () => {
  it('createDocument 写双表且 listDocuments 按时间降序', async () => {
    const a = await createDocument('A', createDoc('A'));
    const b = await createDocument('B', createDoc('B'));
    const list = await listDocuments();
    expect(list.map((m) => m.name)).toEqual(['B', 'A']);
    expect(list.map((m) => m.id)).toEqual([b, a]);
    // docs 表同步写入，doc.name 与文档名一致
    expect((await db.docs.get(a))?.doc.name).toBe('A');
    expect((await db.docs.get(b))?.doc.name).toBe('B');
  });

  it('createDocument 不修改入参对象（spread 覆写 name）', async () => {
    const doc = createDoc('Original');
    const id = await createDocument('Renamed', doc);
    expect(doc.name).toBe('Original');
    expect((await db.docs.get(id))?.doc.name).toBe('Renamed');
  });

  it('openDocument 切换并记录 currentDocId;损坏返回 false', async () => {
    const id = await createDocument('X', createDoc('X'));
    expect(await openDocument(api, id)).toBe(true);
    expect(getCurrentDocId()).toBe(id);
    await db.docs.put({ id: 'bad', doc: { garbage: 1 } as never, updatedAt: 1 });
    expect(await openDocument(api, 'bad')).toBe(false);
  });

  it('deleteDocument 双表清除', async () => {
    const id = await createDocument('D', createDoc('D'));
    await deleteDocument(api, id);
    expect((await listDocuments()).find((m) => m.id === id)).toBeUndefined();
    expect(await db.docs.get(id)).toBeUndefined();
  });

  it('renameDocument 同步 meta 与 doc.name', async () => {
    const id = await createDocument('Old', createDoc('Old'));
    await renameDocument(id, 'New');
    expect((await db.meta.get(id))?.name).toBe('New');
    expect((await db.docs.get(id))?.doc.name).toBe('New');
  });

  it('getCurrentDocId 缺省返回 main', () => {
    expect(getCurrentDocId()).toBe('main');
  });

  it('openDocument 不存在的 id 返回 false 且不改 currentDocId', async () => {
    expect(await openDocument(api, 'nope')).toBe(false);
    expect(getCurrentDocId()).toBe('main');
  });

  it('openDocument 损坏文档备份为 {id}.corrupt.{ts}', async () => {
    await db.docs.put({ id: 'bad', doc: { garbage: 1 } as never, updatedAt: 1 });
    expect(await openDocument(api, 'bad')).toBe(false);
    const backups = await db.docs.where('id').startsWith('bad.corrupt.').toArray();
    expect(backups.length).toBe(1);
  });

  it('删除当前文档后 currentDocId 回落缺省', async () => {
    const id = await createDocument('C', createDoc('C'));
    await openDocument(api, id);
    expect(getCurrentDocId()).toBe(id);
    await deleteDocument(api, id);
    expect(getCurrentDocId()).toBe('main');
  });
});

describe('loadDocument 多文档启动恢复', () => {
  it('恢复最近打开的文档', async () => {
    const a = await createDocument('A', createDoc('A'));
    const b = await createDocument('B', createDoc('B'));
    await openDocument(api, a);
    api = createEditorStore(); // 模拟重启：全新内存态
    await loadDocument(api);
    expect(api.getState().state.doc.name).toBe('A');
    expect(getCurrentDocId()).toBe(a);
    expect(api.getState().state.doc.name).not.toBe('B');
    void b;
  });

  it('旧版 main 数据无 meta 时自动补一条', async () => {
    await db.docs.put({ id: 'main', doc: createDoc('Legacy'), updatedAt: 42 });
    await loadDocument(api);
    expect(api.getState().state.doc.name).toBe('Legacy');
    expect(await db.meta.get('main')).toMatchObject({ id: 'main', name: 'Legacy', updatedAt: 42 });
  });

  it('当前文档被删除后回落到最近的其他文档', async () => {
    const a = await createDocument('A', createDoc('A'));
    const b = await createDocument('B', createDoc('B'));
    await openDocument(api, b);
    await deleteDocument(api, b);
    api = createEditorStore(); // 模拟重启：全新内存态
    await loadDocument(api);
    expect(getCurrentDocId()).toBe(a);
    expect(api.getState().state.doc.name).toBe('A');
  });

  it('数据库为空时不改状态', async () => {
    const before = api.getState().state.doc;
    await loadDocument(api);
    expect(api.getState().state.doc).toBe(before);
    expect(getCurrentDocId()).toBe('main');
  });
});
