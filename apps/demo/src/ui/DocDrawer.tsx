import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDocument,
  deleteDocument,
  listDocuments,
  renameDocument,
  type DocMeta,
} from '../persistence/documents';
import { flushSave } from '../persistence/autosave';
import { TEMPLATES, type Template } from '../persistence/templates';

/** 模板卡缩略示意（56×36 viewBox 内的极简图形） */
function TemplateThumb({ id }: { id: Template['id'] }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 } as const;
  return (
    <svg width="56" height="36" viewBox="0 0 56 36" aria-hidden>
      {id === 'blank' && <rect x="8" y="6" width="40" height="24" rx="2" {...common} strokeDasharray="4 3" />}
      {id === 'flowchart' && (
        <>
          <ellipse cx="12" cy="10" rx="8" ry="5" {...common} />
          <rect x="34" y="5" width="14" height="10" rx="1" {...common} />
          <polygon points="14,20 22,27 14,34 6,27" {...common} />
          <path d="M20 10 H34 M41 15 V27 H22" {...common} />
        </>
      )}
      {id === 'swimlane' && (
        <>
          <rect x="4" y="4" width="48" height="28" rx="1" {...common} />
          <path d="M4 13 H52 M4 22 H52" {...common} />
          <rect x="10" y="7" width="12" height="4" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}

/** 重命名 inline input：复用 PageTabs RenameInput 模式（done 守卫 + IME isComposing 守卫） */
function RenameDocInput({ initial, onCommit }: { initial: string; onCommit: (name: string) => void }) {
  const [draft, setDraft] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);

  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(draft);
  };
  const cancel = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(initial); // 传回原名 = 不产生任何变更
  };

  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, []);

  return (
    <input
      ref={ref}
      data-testid="doc-rename-input"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation(); // 避免触发全局快捷键
        // CJK IME 组合中 Enter/Escape 归属于输入法，不得提交/取消
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancel();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="min-w-0 flex-1 rounded-[var(--radius-m)] border border-[var(--accent)] bg-transparent px-1 text-xs text-[var(--text-primary)] outline-none"
    />
  );
}

export interface DocDrawerProps {
  /** 当前文档 id（App docId state 为单一来源） */
  currentId: string;
  /** 切换/新建/删除回落统一入口：App 内 flushSave → 换 key 重挂载；失败时 App 保持抽屉打开 */
  onSwitch: (id: string) => Promise<void>;
  onClose: () => void;
  /** 重命名当前文档：内存 doc.name 走 Transaction（顶栏随之刷新，进历史可撤销） */
  onRenameCurrent: (name: string) => void;
}

/** 文档抽屉：左侧滑出面板——新建（3 模板卡）+ 最近文档列表（重命名/删除/切换）。
 *  不直接读写编辑器 store：切换经 onSwitch 由宿主（App）完成，当前文档重命名经 onRenameCurrent 回传 */
export function DocDrawer({ currentId, onSwitch, onClose, onRenameCurrent }: DocDrawerProps) {
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  // 待确认删除的文档：应用内确认弹窗（替代 window.confirm，后者阻塞 CDP 自动化）
  const [deleting, setDeleting] = useState<DocMeta | null>(null);

  const refresh = useCallback(async () => {
    setDocs(await listDocuments());
  }, []);

  // 抽屉由宿主条件渲染（drawerOpen && <DocDrawer/>），mount 即「打开」→ 拉取清单
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // 头部文档名取清单（重命名后 refresh 同步）；清单未返回前退化为空串
  const currentName = docs.find((m) => m.id === currentId)?.name ?? '';

  const createFromTemplate = async (t: Template) => {
    const made = t.make();
    const id = await createDocument(made.name, made);
    await onSwitch(id);
  };

  const switchTo = async (id: string) => {
    if (id === currentId) {
      onClose();
      return;
    }
    // 打开失败（不存在/数据损坏）由 App 保持抽屉并 console.warn，这里只负责转发
    await onSwitch(id);
  };

  const commitRename = async (meta: DocMeta, name: string) => {
    const trimmed = name.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === meta.name) return;
    await renameDocument(meta.id, trimmed);
    if (meta.id === currentId) onRenameCurrent(trimmed);
    await refresh();
  };

  const remove = async (meta: DocMeta) => {
    setDeleting(null);
    const wasCurrent = meta.id === currentId;
    // 先冲刷防抖挂起的写入：pending 定时器落盘到旧 id 后被一并删除，
    // 避免删除当前文档后定时器触发把旧内容写进回落 id（幽灵复活）
    await flushSave();
    await deleteDocument(meta.id);
    if (wasCurrent) {
      // 删当前文档：回落打开最近剩余文档；无剩余则新建 blank
      const rest = await listDocuments();
      if (rest.length > 0) {
        await onSwitch(rest[0].id);
      } else {
        const made = TEMPLATES[0].make();
        const id = await createDocument(made.name, made);
        await onSwitch(id);
      }
    }
    await refresh();
  };

  return (
    <div data-testid="doc-drawer-overlay" className="fixed inset-0 z-30">
      {/* 半透明 backdrop：点击关闭抽屉 */}
      <div
        data-testid="doc-drawer-backdrop"
        className="absolute inset-0 bg-black/30"
        onPointerDown={onClose}
      />
      <div
        data-testid="doc-drawer"
        role="dialog"
        aria-label="文档"
        className="drawer-slide absolute bottom-0 left-0 top-0 flex w-72 flex-col border-r border-[var(--border-default)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-[var(--shadow-3)]"
      >
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-default)] px-3">
          <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-sm font-medium" title={currentName}>
            文档 · {currentName}
          </span>
          <button
            type="button"
            data-testid="doc-drawer-close"
            aria-label="关闭"
            onClick={onClose}
            className="rounded-[var(--radius-m)] border border-[var(--border-default)] bg-transparent px-2 py-0.5 text-xs text-[var(--text-primary)] transition-colors duration-100 hover:bg-[var(--bg-hover)]"
          >
            ×
          </button>
        </div>

        <div className="shrink-0 border-b border-[var(--border-default)] px-3 pb-2 pt-3">
          <div className="mb-2 text-xs text-[var(--text-primary)] opacity-60">
            新建
          </div>
          <div className="flex gap-2">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`template-${t.id}`}
                title={`新建${t.name}`}
                onClick={() => void createFromTemplate(t)}
                className="flex flex-1 flex-col items-center gap-1 rounded-[var(--radius-l)] border border-[var(--border-default)] bg-transparent py-2 text-[var(--text-primary)] transition-colors duration-100 hover:bg-[var(--bg-hover)]"
              >
                <TemplateThumb id={t.id} />
                <span className="text-xs">{t.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {docs.length === 0 && (
            <div className="px-1 py-2 text-xs opacity-60">
              暂无文档，从上方模板新建
            </div>
          )}
          {docs.map((m) => {
            const active = m.id === currentId;
            return (
              <div
                key={m.id}
                data-testid={`doc-item-${m.id}`}
                data-doc-id={m.id}
                aria-current={active}
                onClick={() => void switchTo(m.id)}
                className={`group mb-1 flex cursor-pointer items-center gap-1 rounded-[var(--radius-l)] border px-2 py-1.5 text-xs transition-colors duration-100 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-canvas)]'
                    : 'border-[var(--border-default)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {renamingId === m.id ? (
                  <RenameDocInput initial={m.name} onCommit={(name) => void commitRename(m, name)} />
                ) : (
                  <>
                    <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap" title={m.name}>
                      {m.name}
                    </span>
                    <button
                      type="button"
                      data-testid={`doc-rename-${m.id}`}
                      title="重命名"
                      aria-label={`重命名 ${m.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(m.id);
                      }}
                      className="invisible rounded bg-transparent px-0.5 leading-none text-[var(--text-primary)] group-hover:visible"
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      data-testid={`doc-delete-${m.id}`}
                      title="删除"
                      aria-label={`删除 ${m.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleting(m);
                      }}
                      className="invisible rounded bg-transparent px-0.5 leading-none text-[var(--text-primary)] group-hover:visible"
                    >
                      🗑
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 删除确认弹窗：应用内实现（window.confirm 会阻塞 CDP 自动化）；点遮罩/取消关闭，确认才执行删除 */}
      {deleting && (
        <div
          data-testid="doc-delete-confirm"
          role="alertdialog"
          aria-label="删除文档"
          className="absolute inset-0 z-10 flex items-center justify-center bg-black/40"
          onPointerDown={() => setDeleting(null)}
        >
          <div
            className="w-64 rounded-[var(--radius-l)] border border-[var(--border-default)] bg-[var(--bg-panel)] p-4 shadow-[var(--shadow-3)]"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <p className="text-sm text-[var(--text-primary)]">
              删除文档「{deleting.name}」？此操作不可恢复。
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                data-testid="doc-delete-cancel"
                onClick={() => setDeleting(null)}
                className="rounded-[var(--radius-m)] border border-[var(--border-default)] bg-transparent px-2 py-1 text-xs text-[var(--text-primary)] transition-colors duration-100 hover:bg-[var(--bg-hover)]"
              >
                取消
              </button>
              <button
                type="button"
                data-testid="doc-delete-ok"
                onClick={() => void remove(deleting)}
                className="rounded-[var(--radius-m)] border border-[var(--border-default)] bg-transparent px-2 py-1 text-xs text-red-500 transition-colors duration-100 hover:bg-[var(--bg-hover)]"
              >
                删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
