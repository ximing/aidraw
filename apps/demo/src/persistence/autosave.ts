import { db } from './db';
import { importJSON } from '@gmi/xdraw-core';
import type { DiagramDoc, EditorState } from '@gmi/xdraw-core/core';
import { getCurrentDocId, listDocuments, loadDocumentById } from './documents';

export const AUTOSAVE_DELAY = 800;

/** 最近一次自动保存成功的时间戳（ms）localStorage 键；崩溃横幅据此提示「已自动保存至 HH:MM:SS」 */
export const LAST_SAVE_KEY = 'aidraw-last-save';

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
 * 启动恢复：读「最近打开的文档」（currentDocId），返回 { id, doc } 供宿主作 initialDoc 受控挂载。
 * 当前 id 无效（被删/损坏）时回落到最近更新的其他文档；全部失败/库为空返回 null（宿主新建并落库）。
 */
export async function loadCurrentDocument(): Promise<{ id: string; doc: DiagramDoc } | null> {
  try {
    const id = getCurrentDocId();
    await backfillMeta(id);
    const doc = await loadDocumentById(id);
    if (doc) return { id, doc };
    const fallback = (await listDocuments()).find((m) => m.id !== id);
    if (!fallback) return null;
    await backfillMeta(fallback.id);
    const fallbackDoc = await loadDocumentById(fallback.id);
    return fallbackDoc ? { id: fallback.id, doc: fallbackDoc } : null;
  } catch (e) {
    console.warn('[aidraw] restore failed, falling back to in-memory editing:', e);
    return null;
  }
}

/**
 * 立即把给定文档写入「当前」文档 id（防抖窗口外的强制落盘；失败降级 console.warn）。
 * 当前 id 直接复用 documents.ts 的 getCurrentDocId()（等价闭包工厂 createSaver(getDocId) 的 getter），
 * 切换文档时 loadDocumentById 已同步 currentDocId，无需另设模块级可变 currentId。
 */
async function saveNow(doc: DiagramDoc): Promise<void> {
  const id = getCurrentDocId();
  const now = Date.now();
  try {
    await Promise.all([
      db.docs.put({ id, doc, updatedAt: now }),
      db.meta.put({ id, name: doc.name, updatedAt: now }),
    ]);
    // 崩溃横幅用：落盘成功后记录时间（localStorage 不可用时静默跳过，不影响保存本身）
    try {
      localStorage.setItem(LAST_SAVE_KEY, String(now));
    } catch {
      /* ignore */
    }
  } catch (e) {
    console.warn('[aidraw] autosave failed:', e);
  }
}

// 防抖挂起的写入定时器与最新待写 doc（模块级，供 flushSave 取消/冲刷）
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let pendingDoc: DiagramDoc | null = null;
// 在途 saveNow 的 promise：定时器已触发、IDB put 尚未落盘的窄窗，
// flushSave 必须一并 await，否则「删除当前文档 → put 晚于 delete 落盘」会幽灵复活
let inflightSave: Promise<void> | null = null;

/** 发起一次落盘并记录在途 promise（saveNow 内部已 catch，不会 reject） */
function runSave(doc: DiagramDoc): Promise<void> {
  const p = saveNow(doc);
  inflightSave = p;
  void p.finally(() => {
    if (inflightSave === p) inflightSave = null;
  });
  return p;
}

/** AidrawEditor onChange 直挂入口：doc 变更后防抖 800ms 写入 IndexedDB（当前文档 id，并同步 meta）。 */
export function scheduleSave(state: EditorState): void {
  pendingDoc = state.doc;
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    const doc = pendingDoc;
    pendingDoc = null;
    if (doc) void runSave(doc);
  }, AUTOSAVE_DELAY);
}

/**
 * 冲刷防抖挂起的写入 + 等待在途落盘完成。
 * 切换/删除文档前必须调用：否则 800ms 窗口内最后一笔编辑丢失，
 * 或删除当前文档后定时器触发/在途 put 把旧内容写进回落 id（幽灵复活）。
 */
export async function flushSave(): Promise<void> {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
    const doc = pendingDoc;
    pendingDoc = null;
    if (doc) await runSave(doc);
  }
  await inflightSave;
}
