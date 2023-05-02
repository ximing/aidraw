// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import {
  createDocument,
  listDocuments,
  renameDocument,
  deleteDocument,
  loadDocumentById,
  getCurrentDocId,
} from './documents';
import { createDoc } from '@gmi/xdraw-core/core';

beforeEach(async () => {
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

  it('loadDocumentById 返回 doc 并记录 currentDocId；损坏返回 null', async () => {
    const id = await createDocument('X', createDoc('X'));
    const doc = await loadDocumentById(id);
    expect(doc?.name).toBe('X');
    expect(getCurrentDocId()).toBe(id);
    await db.docs.put({ id: 'bad', doc: { garbage: 1 } as never, updatedAt: 1 });
    expect(await loadDocumentById('bad')).toBeNull();
  });

  it('deleteDocument 双表清除', async () => {
    const id = await createDocument('D', createDoc('D'));
    await deleteDocument(id);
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

  it('loadDocumentById 不存在的 id 返回 null 且不改 currentDocId', async () => {
    expect(await loadDocumentById('nope')).toBeNull();
    expect(getCurrentDocId()).toBe('main');
  });

  it('loadDocumentById 损坏文档备份为 {id}.corrupt.{ts}', async () => {
    await db.docs.put({ id: 'bad', doc: { garbage: 1 } as never, updatedAt: 1 });
    expect(await loadDocumentById('bad')).toBeNull();
    const backups = await db.docs.where('id').startsWith('bad.corrupt.').toArray();
    expect(backups.length).toBe(1);
  });

  it('删除当前文档后 currentDocId 回落缺省', async () => {
    const id = await createDocument('C', createDoc('C'));
    await loadDocumentById(id);
    expect(getCurrentDocId()).toBe(id);
    await deleteDocument(id);
    expect(getCurrentDocId()).toBe('main');
  });
});
