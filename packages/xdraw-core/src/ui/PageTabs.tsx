import { useEffect, useRef, useState } from 'react';
import { useEditorStore, useEditorStoreApi } from '../editor/context';
import type { Page } from '../core/model/types';
import { dispatchNewPage } from './commands';
import { Tooltip } from './primitives/Tooltip';

/** 底部多页面标签栏：点击切换 / 双击重命名 / 「+」新建 / hover × 删除（最后一页禁用） */
export function PageTabs() {
  const pages = useEditorStore((s) => s.state.doc.pages);
  const currentPageId = useEditorStore((s) => s.state.meta.currentPageId);
  const dispatch = useEditorStore((s) => s.dispatch);
  const api = useEditorStoreApi();
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const addPage = () => dispatchNewPage(api);

  const switchPage = (pageId: string) => {
    // 已在当前页时不 dispatch：避免点击当前页意外清空 selection
    if (pageId === currentPageId) return;
    dispatch({ steps: [{ kind: 'setCurrentPage', pageId }], label: '切换页面' });
  };

  const deletePage = (pageId: string) => {
    if (pages.length <= 1) return; // step 层亦有守卫，此处仅避免空历史
    dispatch({ steps: [{ kind: 'deletePage', pageId }], label: '删除页面' });
  };

  const renamePage = (pageId: string, name: string) => {
    const trimmed = name.trim();
    const page = pages.find((p) => p.id === pageId);
    // 空名或未修改时不 dispatch，避免空历史
    if (!page || !trimmed || trimmed === page.name) return;
    dispatch({ steps: [{ kind: 'renamePage', pageId, name: trimmed }], label: '重命名页面' });
  };

  return (
    <div
      data-testid="page-tabs"
      className="flex h-8 items-stretch gap-0 overflow-x-auto px-2"
      style={{
        background: 'var(--panel-bg)',
        borderTop: '1px solid var(--panel-border)',
        color: 'var(--text)',
      }}
    >
      {pages.map((page) => (
        <PageTab
          key={page.id}
          page={page}
          active={page.id === currentPageId}
          canDelete={pages.length > 1}
          renaming={renamingId === page.id}
          onSwitch={() => switchPage(page.id)}
          onStartRename={() => setRenamingId(page.id)}
          onCommitRename={(name) => {
            renamePage(page.id, name);
            setRenamingId(null);
          }}
          onDelete={() => deletePage(page.id)}
        />
      ))}
      <Tooltip label="新建页面">
        <button
          type="button"
          data-testid="page-add"
          onClick={addPage}
          className="my-1 rounded-lg border border-[var(--panel-border)] bg-transparent px-2 text-sm text-[var(--text)] transition-colors duration-100 hover:bg-[var(--hover-bg)]"
        >
          +
        </button>
      </Tooltip>
    </div>
  );
}

interface PageTabProps {
  page: Page;
  active: boolean;
  canDelete: boolean;
  renaming: boolean;
  onSwitch: () => void;
  onStartRename: () => void;
  onCommitRename: (name: string) => void;
  onDelete: () => void;
}

function PageTab({ page, active, canDelete, renaming, onSwitch, onStartRename, onCommitRename, onDelete }: PageTabProps) {
  if (renaming) {
    // key=page.id 由父级 key 保证；进入重命名时重挂载，draft 重置为当前页名
    return <RenameInput page={page} onCommit={onCommitRename} />;
  }
  return (
    // 整名 tooltip：名称截断（max-w 160 + ellipsis）时仍可读全名
    <Tooltip label={page.name}>
      <div
        data-testid={`page-tab-${page.id}`}
        data-page-id={page.id}
        role="tab"
        aria-selected={active}
        onClick={onSwitch}
        onDoubleClick={onStartRename}
        className={`group relative my-1 flex cursor-pointer items-center gap-1 rounded-lg px-3 text-xs select-none${
          active ? ' bg-[var(--canvas-bg)]' : ' bg-transparent hover:bg-[var(--hover-bg)]'
        }`}
        style={{
          color: 'var(--text)',
          border: '1px solid var(--panel-border)',
          borderColor: active ? 'var(--accent)' : 'var(--panel-border)',
          maxWidth: 160,
        }}
      >
        <span className="overflow-hidden text-ellipsis whitespace-nowrap">{page.name}</span>
        {canDelete && (
          <button
            type="button"
            data-testid={`page-delete-${page.id}`}
            aria-label={`删除 ${page.name}`}
            onClick={(e) => {
              e.stopPropagation(); // 不触发切换
              onDelete();
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            // 16×16 命中区 + hover 背景 + 过渡（v0.6 M4）；背景走 class，行内 background 会压 hover 态
            className="invisible flex h-4 w-4 items-center justify-center rounded-[var(--radius-s)] bg-transparent leading-none text-[var(--text)] transition-colors duration-100 hover:bg-[var(--hover-bg)] group-hover:visible"
          >
            ×
          </button>
        )}
      </div>
    </Tooltip>
  );
}

function RenameInput({ page, onCommit }: { page: Page; onCommit: (name: string) => void }) {
  const [draft, setDraft] = useState(page.name);
  const ref = useRef<HTMLInputElement>(null);
  // done：已提交或已取消，防止 Enter/blur 多路径重复触发
  const doneRef = useRef(false);

  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(draft);
  };
  const cancel = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(page.name); // 传回原名 = 不产生任何变更
  };

  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, []);

  return (
    <div className="my-1 flex items-center rounded-lg px-1" style={{ border: '1px solid var(--accent)' }}>
      <input
        ref={ref}
        data-testid="page-rename-input"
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
        onDoubleClick={(e) => e.stopPropagation()}
        className="w-24 bg-transparent px-1 text-xs"
        style={{ color: 'var(--text)', outline: 'none' }}
      />
    </div>
  );
}
