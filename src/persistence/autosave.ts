import { db } from './db';
import { importJSON } from './export';
import { getCurrentDocId, listDocuments, openDocument } from './documents';
import { useEditorStore } from '../store/editorStore';
import type { DiagramDoc } from '../core/model/types';

export const AUTOSAVE_DELAY = 800;

/**
 * 校验持久化数据并返回全新可信任副本；不合法返回 null。
 * IndexedDB 数据可能被污染或来自旧版本 schema，恢复前必须过 importJSON 校验。
 */
export function validateDoc(raw: unknown): DiagramDoc | null {
  try {
    return importJSON(JSON.stringify(raw));
  } catch {
    return null;
  }
}

/** 坏数据备份：把无法通过校验的存储行复制为 `{id}.corrupt.{ts}`，保留现场供人工排查。 */
export async function backupCorruptDoc(id: string): Promise<void> {
  const row = await db.docs.get(id);
  if (row) await db.docs.put({ ...row, id: `${id}.corrupt.${Date.now()}` });
}

/** 旧版数据兼容：docs 里有行但 meta 缺失时（v1 单文档 'main'），补一条 meta 记录。 */
async function backfillMeta(id: string): Promise<void> {
  const [row, meta] = await Promise.all([db.docs.get(id), db.meta.get(id)]);
  if (!row || meta) return;
  const name = typeof row.doc?.name === 'string' ? row.doc.name : '未命名文档';
  await db.meta.put({ id, name, updatedAt: row.updatedAt });
}

/**
 * 启动恢复：打开「最近打开的文档」（currentDocId）。
 * 当前 id 无效（被删/损坏）时回落到最近更新的其他文档；全部失败则保持内存新文档。
 */
export async function loadDocument(): Promise<void> {
  try {
    const id = getCurrentDocId();
    await backfillMeta(id);
    if (await openDocument(id)) return;
    const fallback = (await listDocuments()).find((m) => m.id !== id);
    if (!fallback) return;
    await backfillMeta(fallback.id);
    await openDocument(fallback.id);
  } catch (e) {
    console.warn('[aidraw] restore failed, falling back to in-memory editing:', e);
  }
}

/** 订阅 store，doc 变更后防抖 800ms 写入 IndexedDB（当前文档 id，并同步 meta）。返回取消订阅函数。 */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return useEditorStore.subscribe((s, prev) => {
    if (s.state.doc === prev.state.doc) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const id = getCurrentDocId();
      const doc = useEditorStore.getState().state.doc;
      const now = Date.now();
      void Promise.all([
        db.docs.put({ id, doc, updatedAt: now }),
        db.meta.put({ id, name: doc.name, updatedAt: now }),
      ]).catch((e: unknown) => console.warn('[aidraw] autosave failed:', e));
    }, AUTOSAVE_DELAY);
  });
}
