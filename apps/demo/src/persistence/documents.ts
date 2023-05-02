import { db, type DocMeta } from './db';
import { validateDoc, backupCorruptDoc } from './autosave';
import { createId, type DiagramDoc } from '@gmi/xdraw-core/core';

export type { DocMeta } from './db';

const CURRENT_DOC_KEY = 'aidraw-current-doc';
const DEFAULT_DOC_ID = 'main';

/** 当前文档 id（localStorage 持久化），缺省 'main' 兼容旧版单文档数据。 */
export function getCurrentDocId(): string {
  return localStorage.getItem(CURRENT_DOC_KEY) ?? DEFAULT_DOC_ID;
}

/** 记录当前文档 id：打开/新建文档成功后调用（自动保存的落盘目标随它走）。 */
export function setCurrentDocId(id: string): void {
  localStorage.setItem(CURRENT_DOC_KEY, id);
}

function clearCurrentDocId(): void {
  localStorage.removeItem(CURRENT_DOC_KEY);
}

// 同一毫秒内连续创建时保证 updatedAt 严格递增，使 listDocuments 排序确定
let lastTimestamp = 0;
function nextTimestamp(): number {
  const now = Date.now();
  lastTimestamp = now > lastTimestamp ? now : lastTimestamp + 1;
  return lastTimestamp;
}

/** 文档清单，按 updatedAt 降序。 */
export async function listDocuments(): Promise<DocMeta[]> {
  const all = await db.meta.toArray();
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 新建文档：写 docs + meta 双表，返回新 id。入参 doc 不被修改（spread 覆写 name）。 */
export async function createDocument(name: string, doc: DiagramDoc): Promise<string> {
  const id = createId();
  const now = nextTimestamp();
  await db.transaction('rw', db.docs, db.meta, async () => {
    await db.docs.put({ id, doc: { ...doc, name }, updatedAt: now });
    await db.meta.put({ id, name, updatedAt: now });
  });
  return id;
}

/** 重命名：同步 meta.name 与 docs 里的 doc.name。 */
export async function renameDocument(id: string, name: string): Promise<void> {
  await db.transaction('rw', db.docs, db.meta, async () => {
    const row = await db.docs.get(id);
    if (row) await db.docs.put({ ...row, doc: { ...row.doc, name } });
    const meta = await db.meta.get(id);
    if (meta) await db.meta.put({ ...meta, name });
  });
}

/**
 * 删除文档：docs + meta 双删；若删的是当前文档，currentDocId 回落缺省。
 * 调用方必须先 flushSave()：本函数不持有编辑器引用，无法自行冲刷防抖挂起的写入。
 */
export async function deleteDocument(id: string): Promise<void> {
  await db.transaction('rw', db.docs, db.meta, async () => {
    await db.docs.delete(id);
    await db.meta.delete(id);
  });
  if (getCurrentDocId() === id) clearCurrentDocId();
}

/**
 * 读取文档：校验 → 记录 currentDocId → 返回 doc。
 * 文档不存在或校验失败返回 null；损坏数据先备份为 {id}.corrupt.{ts}。
 * 编辑器内的挂载/替换职责由调用方承担（App 以 key 重挂载 initialDoc）。
 */
export async function loadDocumentById(id: string): Promise<DiagramDoc | null> {
  try {
    const row = await db.docs.get(id);
    if (!row) return null;
    const doc = validateDoc(row.doc);
    if (!doc) {
      await backupCorruptDoc(id);
      return null;
    }
    setCurrentDocId(id);
    return doc;
  } catch (e) {
    console.warn('[aidraw] loadDocumentById failed:', e);
    return null;
  }
}
