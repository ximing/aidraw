import { useEffect, useRef, useState } from 'react';
import { useEditorStore, useEditorStoreApi } from '../editor/context';
import type { Page } from '../core/model/types';
import { dispatchNewPage } from './commands';
import { Tooltip } from './primitives/Tooltip';

/** 横向位移超过该阈值才进入拖拽态（防误触，保留点击切换） */
const DRAG_THRESHOLD = 4;

/** 拖拽手势（ref 持有，pointer 事件热路径不触发渲染） */
interface DragGesture {
  pageId: string;
  startX: number;
  originIndex: number;
  /** 被拖 tab 原始中线（激活前测量，不受后续 transform 影响） */
  originCenter: number;
  /** 被拖 tab 宽度：其余 tab 让位位移量 */
  width: number;
  /** 其余 tab 的中线快照（激活时原始顺序测量） */
  centers: number[];
  /** 最近一次插入位（其余 tab 序列中的下标） */
  over: number;
  active: boolean;
}

/** 拖拽渲染态（setState 驱动：被拖 tab 跟随 + 其余让位） */
interface DragRender {
  pageId: string;
  dx: number;
  /** 插入位（其余 tab 序列中的下标） */
  over: number;
  /** 被拖 tab 原始下标（全量 pages 序列） */
  origin: number;
  width: number;
}

/**
 * 其余 tab 的让位位移：被拖 tab 原槽空出（宽 width），插入位在其后时中间的 tab 左移补位，
 * 插入位在其前时中间的 tab 右移让位。fullIndex 为该 tab 在全量 pages 中的下标。
 */
function shiftFor(drag: DragRender, fullIndex: number): number {
  // j = 该 tab 在「排除被拖 tab」序列中的下标
  const j = fullIndex < drag.origin ? fullIndex : fullIndex - 1;
  if (drag.over <= drag.origin) {
    return j >= drag.over && j < drag.origin ? drag.width : 0;
  }
  return j >= drag.origin && j < drag.over ? -drag.width : 0;
}

/** 底部多页面标签栏：点击切换 / 双击重命名 / 拖拽重排 / 「+」新建 / hover × 删除（最后一页禁用） */
export function PageTabs() {
  const pages = useEditorStore((s) => s.state.doc.pages);
  const currentPageId = useEditorStore((s) => s.state.meta.currentPageId);
  const dispatch = useEditorStore((s) => s.dispatch);
  const api = useEditorStoreApi();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragRender | null>(null);
  const tabRefs = useRef(new Map<string, HTMLDivElement>());
  const gestureRef = useRef<DragGesture | null>(null);
  // 拖拽落位后的下一次 click 吞掉（pointerup 后浏览器仍会派发 click，不能触发切换）
  const suppressClickRef = useRef(false);

  const addPage = () => dispatchNewPage(api);

  const switchPage = (pageId: string) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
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

  const reorderPage = (pageId: string, toIndex: number) => {
    const from = api.getState().state.doc.pages.findIndex((p) => p.id === pageId);
    if (from < 0 || from === toIndex) return; // 原位不 dispatch，避免空历史
    dispatch({ steps: [{ kind: 'reorderPages', pageId, toIndex }], label: '移动页面' });
  };

  const onTabPointerDown = (e: React.PointerEvent<HTMLDivElement>, page: Page, index: number) => {
    if (e.button !== 0 || renamingId !== null) return;
    // × 删除按钮区域不启动拖拽（其 click 已 stopPropagation，这里拦 pointerdown）
    if ((e.target as HTMLElement).closest('button')) return;
    const el = tabRefs.current.get(page.id);
    const rect = el?.getBoundingClientRect();
    gestureRef.current = {
      pageId: page.id,
      startX: e.clientX,
      originIndex: index,
      originCenter: rect ? rect.left + rect.width / 2 : e.clientX,
      width: rect?.width ?? 0,
      centers: [],
      over: index,
      active: false,
    };
    // 捕获指针：拖出 tab 外仍持续收到 move/up（happy-dom 等环境不支持时静默降级为 window 监听）
    try {
      el?.setPointerCapture(e.pointerId);
    } catch {
      /* 环境不支持 pointer capture 时由 window 监听兜底 */
    }
  };

  // window 级 move/up/cancel：手势状态全走 ref，仅激活后 setDrag 驱动让位渲染
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g) return;
      const dx = e.clientX - g.startX;
      if (!g.active) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        g.active = true;
        // 激活时快照其余 tab 中线（原始顺序；渲染让位 transform 前的布局位）
        g.centers = api
          .getState()
          .state.doc.pages.filter((p) => p.id !== g.pageId)
          .map((p) => {
            const r = tabRefs.current.get(p.id)?.getBoundingClientRect();
            return r ? r.left + r.width / 2 : 0;
          });
      }
      const center = g.originCenter + dx;
      g.over = g.centers.filter((c) => c < center).length;
      setDrag({ pageId: g.pageId, dx, over: g.over, origin: g.originIndex, width: g.width });
    };
    const finish = (commit: boolean) => {
      const g = gestureRef.current;
      gestureRef.current = null;
      if (!g?.active) return;
      setDrag(null);
      suppressClickRef.current = true;
      if (commit && g.over !== g.originIndex) reorderPage(g.pageId, g.over);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    // reorderPage 依赖 dispatch/api（均稳定）；pages 经 api.getState() 现读
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, dispatch]);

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
      {pages.map((page, i) => (
        <PageTab
          key={page.id}
          page={page}
          active={page.id === currentPageId}
          canDelete={pages.length > 1}
          renaming={renamingId === page.id}
          drag={drag?.pageId === page.id ? drag : null}
          shiftX={drag && drag.pageId !== page.id ? shiftFor(drag, i) : 0}
          innerRef={(el) => {
            if (el) tabRefs.current.set(page.id, el);
            else tabRefs.current.delete(page.id);
          }}
          onPointerDown={(e) => onTabPointerDown(e, page, i)}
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
  /** 本 tab 正被拖拽时的渲染态（null = 未被拖） */
  drag: DragRender | null;
  /** 让位位移（仅其他 tab 且拖拽中；0 = 不动） */
  shiftX: number;
  innerRef: (el: HTMLDivElement | null) => void;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onSwitch: () => void;
  onStartRename: () => void;
  onCommitRename: (name: string) => void;
  onDelete: () => void;
}

function PageTab({
  page,
  active,
  canDelete,
  renaming,
  drag,
  shiftX,
  innerRef,
  onPointerDown,
  onSwitch,
  onStartRename,
  onCommitRename,
  onDelete,
}: PageTabProps) {
  if (renaming) {
    // key=page.id 由父级 key 保证；进入重命名时重挂载，draft 重置为当前页名
    return <RenameInput page={page} onCommit={onCommitRename} />;
  }
  const style: React.CSSProperties = {
    color: 'var(--text)',
    border: '1px solid var(--panel-border)',
    borderColor: active ? 'var(--accent)' : 'var(--panel-border)',
    maxWidth: 160,
  };
  if (drag) {
    // 被拖 tab：跟随指针 + 半透明 + 置顶；无过渡（逐帧跟随）
    style.transform = `translateX(${drag.dx}px)`;
    style.opacity = 0.6;
    style.zIndex = 10;
    style.cursor = 'grabbing';
  } else if (shiftX !== 0) {
    // 其余 tab 按插入位实时让位；落位后 drag=null 无过渡归位
    style.transform = `translateX(${shiftX}px)`;
    style.transition = 'transform var(--anim-fast) ease';
  }
  return (
    // 整名 tooltip：名称截断（max-w 160 + ellipsis）时仍可读全名
    <Tooltip label={page.name}>
      <div
        ref={innerRef}
        data-testid={`page-tab-${page.id}`}
        data-page-id={page.id}
        data-dragging={drag !== null || undefined}
        role="tab"
        aria-selected={active}
        onPointerDown={onPointerDown}
        onClick={onSwitch}
        onDoubleClick={onStartRename}
        className={`group relative my-1 flex cursor-pointer items-center gap-1 rounded-lg px-3 text-xs select-none${
          active ? ' bg-[var(--canvas-bg)]' : ' bg-transparent hover:bg-[var(--hover-bg)]'
        }`}
        style={style}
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
