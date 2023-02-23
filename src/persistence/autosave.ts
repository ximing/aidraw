import { db } from './db';
import { importJSON } from './export';
import { useEditorStore } from '../store/editorStore';
import type { DiagramDoc } from '../core/model/types';

const DOC_ID = 'main';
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

/** 启动恢复：从 IndexedDB 读回文档并走 store 的 sanctioned load 路径；失败静默降级为内存编辑。 */
export async function loadDocument(): Promise<void> {
  try {
    const row = await db.docs.get(DOC_ID);
    if (!row) return;
    const doc = validateDoc(row.doc);
    if (doc) {
      useEditorStore.getState().replaceDoc(doc);
    } else {
      await backupCorruptDoc(DOC_ID);
    }
  } catch (e) {
    console.warn('[aidraw] restore failed, falling back to in-memory editing:', e);
  }
}

/** 订阅 store，doc 变更后防抖 800ms 写入 IndexedDB。返回取消订阅函数。 */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return useEditorStore.subscribe((s, prev) => {
    if (s.state.doc === prev.state.doc) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void db.docs
        .put({ id: DOC_ID, doc: useEditorStore.getState().state.doc, updatedAt: Date.now() })
        .catch((e: unknown) => console.warn('[aidraw] autosave failed:', e));
    }, AUTOSAVE_DELAY);
  });
}
