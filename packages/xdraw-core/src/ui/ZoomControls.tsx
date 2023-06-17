import { useEffect, useState } from 'react';
import { useEditorStore, useEditorStoreApi, usePortalContainer } from '../editor/context';
import { getInstanceRoot } from '../editor/activeInstance';
import { currentPage } from '../core/state/initial';
import { nodeBBox, unionBBox, type BBox } from '../core/geometry/bbox';
import { fitViewport, zoomAtPoint } from '../store/viewport';
import { MenuSeparator } from './primitives/Menu';
import { Tooltip } from './primitives/Tooltip';

const ZOOM_STEP = 1.25;
const PRESETS = [50, 100, 200, 400] as const;

// focus-visible 环与 IconButton 同体系（--focus-ring 外发光，v0.6 M4）
const btnClass =
  'flex h-7 cursor-pointer items-center justify-center rounded-[var(--radius-m)] px-2 text-xs text-[var(--text)] transition-colors duration-100 outline-none hover:bg-[var(--hover-bg)] focus-visible:shadow-[0_0_0_2px_var(--focus-ring)]';
const itemClass =
  'flex w-full cursor-pointer items-center px-3 py-1.5 text-left text-xs whitespace-nowrap transition-colors duration-100 hover:bg-[var(--hover-bg)]';

/**
 * 缩放控件（底栏栏内组件）：- / {zoom%}（菜单：50/100/200/400/适应屏幕）/ +。
 * 缩放围绕画布中心（zoomAtPoint）；适应屏幕 = fitViewport(全内容 unionBBox)。
 * 视口尺寸取画布元素（data-testid="canvas"）矩形——与控件挂载位置无关。
 */
export function ZoomControls() {
  const state = useEditorStore((s) => s.state);
  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);
  const [menuOpen, setMenuOpen] = useState(false);
  // 画布查询限定本编辑器根内（多实例正确）：portal 容器优先，实例注册表根兜底——
  // 不再 fallback document.querySelector（多实例下会命中别的实例画布）
  const portalContainer = usePortalContainer();
  const api = useEditorStoreApi();

  const viewSize = () => {
    const r = (
      portalContainer?.querySelector('[data-testid="canvas"]') ??
      getInstanceRoot(api)?.querySelector('[data-testid="canvas"]')
    )?.getBoundingClientRect();
    return r ? { width: r.width, height: r.height } : null;
  };

  /** 围绕视口中心缩放：factor 直接乘在 zoom 上（zoomAtPoint 内部 clamp 上下限） */
  const zoomBy = (factor: number) => {
    const v = viewSize();
    if (!v) return;
    setViewport(zoomAtPoint(viewport, v.width / 2, v.height / 2, factor));
  };

  const zoomTo = (pct: number) => {
    zoomBy(pct / 100 / viewport.zoom);
    setMenuOpen(false);
  };

  const fit = () => {
    const v = viewSize();
    if (!v) return;
    const page = currentPage(state);
    // hidden 节点（v4）不计入 fit 范围
    const boxes: BBox[] = page.nodeOrder.filter((id) => !page.nodes[id]!.hidden).map((id) => nodeBBox(page.nodes[id]!));
    // 边端点落在节点边框上，只有自由 waypoint 可能超出节点 bbox；任一端 hidden 的边不渲染，其 waypoint 同样不计
    for (const id of page.edgeOrder) {
      const e = page.edges[id]!;
      if (page.nodes[e.source.nodeId]?.hidden || page.nodes[e.target.nodeId]?.hidden) continue;
      for (const w of e.waypoints) boxes.push({ x: w.x, y: w.y, width: 0, height: 0 });
    }
    setViewport(fitViewport(unionBBox(boxes), v.width, v.height));
    setMenuOpen(false);
  };

  // 菜单打开时点击任意处关闭（% 按钮自身的 toggle 与之等效，不冲突）；Esc 关闭（与 ContextMenu/CommandPalette 一致）
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // 捕获阶段拦截：菜单打开时 Esc 只关菜单，不穿透到全局清空选区
      e.stopPropagation();
      close();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [menuOpen]);

  return (
    // 根节点拦 pointerdown：window 级"点击外部关菜单"监听只接收控件外的点击，
    // 否则菜单内 preset/fit 会在 click 派发前被卸载，onClick 永远不触发
    <div
      data-testid="zoom-controls"
      className="flex items-center gap-0.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Tooltip label="缩小">
        <button type="button" data-testid="zoom-out" aria-label="缩小" onClick={() => zoomBy(1 / ZOOM_STEP)} className={btnClass}>
          −
        </button>
      </Tooltip>
      <div className="relative">
        <Tooltip label="缩放比例">
          <button
            type="button"
            data-testid="zoom-menu"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className={`${btnClass} w-14 tabular-nums`}
          >
            {Math.round(viewport.zoom * 100)}%
          </button>
        </Tooltip>
        {menuOpen && (
          <div
            role="menu"
            className="menu-pop absolute right-0 bottom-full mb-1 min-w-[120px] rounded-[var(--radius-l)] border py-1 shadow-[var(--shadow-2)]"
            style={{
              background: 'var(--panel-bg)',
              borderColor: 'var(--panel-border)',
              color: 'var(--text)',
              // 菜单向上弹出，缩放动效从右下原点展开
              transformOrigin: 'bottom right',
            }}
          >
            {PRESETS.map((p) => (
              <button key={p} type="button" data-testid={`zoom-preset-${p}`} onClick={() => zoomTo(p)} className={itemClass}>
                {p}%
              </button>
            ))}
            <MenuSeparator />
            <button type="button" data-testid="zoom-fit" onClick={fit} className={itemClass}>
              适应屏幕
            </button>
          </div>
        )}
      </div>
      <Tooltip label="放大">
        <button type="button" data-testid="zoom-in" aria-label="放大" onClick={() => zoomBy(ZOOM_STEP)} className={btnClass}>
          +
        </button>
      </Tooltip>
    </div>
  );
}
