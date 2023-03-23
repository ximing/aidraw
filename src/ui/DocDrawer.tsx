import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import {
  createDocument,
  deleteDocument,
  getCurrentDocId,
  listDocuments,
  openDocument,
  renameDocument,
  type DocMeta,
} from '../persistence/documents';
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
      className="min-w-0 flex-1 rounded-md bg-transparent px-1 text-xs"
      style={{ color: 'var(--text)', outline: 'none', border: '1px solid var(--accent)' }}
    />
  );
}

/** 文档抽屉：左侧滑出面板——新建（3 模板卡）+ 最近文档列表（重命名/删除/切换） */
export function DocDrawer() {
  const open = useEditorStore((s) => s.drawerOpen);
  const setOpen = useEditorStore((s) => s.setDrawerOpen);
  const dispatch = useEditorStore((s) => s.dispatch);
  // 订阅 doc 对象本身：切换/重命名文档后刷新当前高亮与文档名
  const doc = useEditorStore((s) => s.state.doc);
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setDocs(await listDocuments());
  }, []);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  if (!open) return null;
  const currentId = getCurrentDocId();

  const createFromTemplate = async (t: Template) => {
    const made = t.make();
    const id = await createDocument(made.name, made);
    await openDocument(id);
    setOpen(false);
  };

  const switchTo = async (id: string) => {
    if (id !== currentId) await openDocument(id);
    setOpen(false);
  };

  const commitRename = async (meta: DocMeta, name: string) => {
    const trimmed = name.trim();
    setRenamingId(null);
    if (!trimmed || trimmed === meta.name) return;
    await renameDocument(meta.id, trimmed);
    // 重命名当前文档：内存 doc.name 走 Transaction 同步（顶栏随之刷新，进历史可撤销）
    if (meta.id === currentId) {
      dispatch({ steps: [{ kind: 'renameDoc', name: trimmed }], label: '重命名文档' });
    }
    await refresh();
  };

  const remove = async (meta: DocMeta) => {
    if (!window.confirm(`删除文档「${meta.name}」？此操作不可恢复。`)) return;
    const wasCurrent = meta.id === currentId;
    await deleteDocument(meta.id);
    if (wasCurrent) {
      // 删当前文档：回落打开最近剩余文档；无剩余则新建 blank
      const rest = await listDocuments();
      if (rest.length > 0) {
        await openDocument(rest[0].id);
      } else {
        const made = TEMPLATES[0].make();
        const id = await createDocument(made.name, made);
        await openDocument(id);
      }
    }
    await refresh();
  };

  return (
    <div data-testid="doc-drawer-overlay" className="fixed inset-0 z-30">
      {/* 半透明 backdrop：点击关闭抽屉 */}
      <div
        data-testid="doc-drawer-backdrop"
        className="absolute inset-0"
        style={{ background: 'rgba(0,0,0,0.3)' }}
        onPointerDown={() => setOpen(false)}
      />
      <div
        data-testid="doc-drawer"
        role="dialog"
        aria-label="文档"
        className="absolute bottom-0 left-0 top-0 flex w-72 flex-col"
        style={{
          background: 'var(--panel-bg)',
          borderRight: '1px solid var(--panel-border)',
          color: 'var(--text)',
        }}
      >
        <div
          className="flex h-10 shrink-0 items-center justify-between px-3"
          style={{ borderBottom: '1px solid var(--panel-border)' }}
        >
          <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-sm font-medium" title={doc.name}>
            文档 · {doc.name}
          </span>
          <button
            type="button"
            data-testid="doc-drawer-close"
            aria-label="关闭"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-[var(--panel-border)] bg-transparent px-2 py-0.5 text-xs text-[var(--text)] hover:bg-[var(--hover-bg)]"
          >
            ×
          </button>
        </div>

        <div className="shrink-0 px-3 pb-2 pt-3" style={{ borderBottom: '1px solid var(--panel-border)' }}>
          <div className="mb-2 text-xs" style={{ color: 'var(--text)', opacity: 0.6 }}>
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
                className="flex flex-1 flex-col items-center gap-1 rounded-lg border border-[var(--panel-border)] bg-transparent py-2 text-[var(--text)] hover:bg-[var(--hover-bg)]"
              >
                <TemplateThumb id={t.id} />
                <span className="text-xs">{t.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {docs.length === 0 && (
            <div className="px-1 py-2 text-xs" style={{ opacity: 0.6 }}>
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
                className={`group mb-1 flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs${
                  active ? '' : ' hover:bg-[var(--hover-bg)]'
                }`}
                style={{
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--panel-border)'}`,
                  background: active ? 'var(--canvas-bg)' : 'transparent',
                }}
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
                      className="invisible rounded px-0.5 leading-none group-hover:visible"
                      style={{ background: 'transparent', color: 'var(--text)' }}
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
                        void remove(m);
                      }}
                      className="invisible rounded px-0.5 leading-none group-hover:visible"
                      style={{ background: 'transparent', color: 'var(--text)' }}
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
    </div>
  );
}
