import { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { currentPage } from '../core/state/initial';
import { nodeBBox, unionBBox, type BBox } from '../core/geometry/bbox';
import { fitViewport, zoomAtPoint } from '../store/viewport';

const ZOOM_STEP = 1.25;
const PRESETS = [50, 100, 200, 400] as const;

const btnClass =
  'flex h-7 cursor-pointer items-center justify-center rounded-md px-2 text-xs text-[var(--text)] hover:bg-[var(--hover-bg)]';
const itemClass =
  'flex w-full cursor-pointer items-center px-3 py-1.5 text-left text-xs whitespace-nowrap hover:bg-[var(--hover-bg)]';

/**
 * 右下角缩放控件：- / {zoom%}（菜单：50/100/200/400/适应屏幕）/ +。
 * 缩放围绕画布中心（zoomAtPoint）；适应屏幕 = fitViewport(全内容 unionBBox)。
 * 视口尺寸取父容器（画布区）矩形——控件须挂载在画布容器的 relative  div 内。
 */
export function ZoomControls() {
  const state = useEditorStore((s) => s.state);
  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);
  const rootRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const viewSize = () => {
    const r = rootRef.current?.parentElement?.getBoundingClientRect();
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
    const boxes: BBox[] = page.nodeOrder.map((id) => nodeBBox(page.nodes[id]!));
    // 边端点落在节点边框上，只有自由 waypoint 可能超出节点 bbox
    for (const id of page.edgeOrder) {
      for (const w of page.edges[id]!.waypoints) boxes.push({ x: w.x, y: w.y, width: 0, height: 0 });
    }
    setViewport(fitViewport(unionBBox(boxes), v.width, v.height));
    setMenuOpen(false);
  };

  // 菜单打开时点击外部关闭（控件根已 stopPropagation，这里只接收外部点击）
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menuOpen]);

  return (
    <div
      ref={rootRef}
      data-testid="zoom-controls"
      className="absolute right-3 bottom-3 z-10 flex items-center gap-0.5 rounded-lg border px-1 py-0.5 shadow-lg"
      style={{ background: 'var(--panel-bg)', borderColor: 'var(--panel-border)' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button type="button" data-testid="zoom-out" title="缩小" aria-label="缩小" onClick={() => zoomBy(1 / ZOOM_STEP)} className={btnClass}>
        −
      </button>
      <div className="relative">
        <button
          type="button"
          data-testid="zoom-menu"
          title="缩放比例"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className={`${btnClass} w-14 tabular-nums`}
        >
          {Math.round(viewport.zoom * 100)}%
        </button>
        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 bottom-full mb-1 min-w-[120px] rounded-lg border py-1 shadow-lg"
            style={{ background: 'var(--panel-bg)', borderColor: 'var(--panel-border)', color: 'var(--text)' }}
          >
            {PRESETS.map((p) => (
              <button key={p} type="button" data-testid={`zoom-preset-${p}`} onClick={() => zoomTo(p)} className={itemClass}>
                {p}%
              </button>
            ))}
            <button type="button" data-testid="zoom-fit" onClick={fit} className={itemClass}>
              适应屏幕
            </button>
          </div>
        )}
      </div>
      <button type="button" data-testid="zoom-in" title="放大" aria-label="放大" onClick={() => zoomBy(ZOOM_STEP)} className={btnClass}>
        +
      </button>
    </div>
  );
}
