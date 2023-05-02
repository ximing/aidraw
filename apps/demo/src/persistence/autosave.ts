import { db } from './db';
import { importJSON } from '@gmi/xdraw-core/persistence/export';
import { getCurrentDocId, listDocuments, openDocument } from './documents';
import { useEditorStore } from '@gmi/xdraw-core/store/editorStore';
import type { DiagramDoc } from '@gmi/xdraw-core/core/model/types';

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

/** 立即把当前内存文档写入当前文档 id（防抖窗口外的强制落盘；失败降级 console.warn）。 */
async function saveNow(): Promise<void> {
  const id = getCurrentDocId();
  const doc = useEditorStore.getState().state.doc;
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

// 防抖挂起的写入定时器（模块级，供 flushAutosave 取消/冲刷）
let pendingTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 冲刷防抖挂起的写入：有 pending 定时器则取消并立即落盘到**当前**文档 id。
 * 切换/删除文档前必须调用：否则 800ms 窗口内最后一笔编辑丢失，
 * 或删除当前文档后定时器触发把旧内容写进回落 id（幽灵复活）。
 */
export async function flushAutosave(): Promise<void> {
  if (!pendingTimer) return;
  clearTimeout(pendingTimer);
  pendingTimer = null;
  await saveNow();
}

/** 订阅 store，doc 变更后防抖 800ms 写入 IndexedDB（当前文档 id，并同步 meta）。返回取消订阅函数。 */
export function startAutosave(): () => void {
  return useEditorStore.subscribe((s, prev) => {
    if (s.state.doc === prev.state.doc) return;
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      void saveNow();
    }, AUTOSAVE_DELAY);
  });
}
