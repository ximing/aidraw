import { useState } from 'react';
import { useEditorStore, useEditorStoreApi } from '../editor/context';
import { getInstanceRoot } from '../editor/activeInstance';
import { currentPage } from '../core/state/initial';
import { nodeBBox, unionBBox } from '../core/geometry/bbox';

const W = 160;
const H = 120;
const PAD = 8;
const EMPTY_CONTENT = { x: 0, y: 0, width: 800, height: 600 };

interface PanSession {
  px: number;
  py: number;
  vx: number;
  vy: number;
}

/**
 * minimap 悬浮图（底栏 toggle 开关）：内容 bbox 等比缩进 160×120，
 * 节点画填充 rect（文字/边 v1 略），accent 框为当前视口。
 * 交互：点击背景 = 视口居中到该点；拖视口框 = 平移。HTML 浮层自有指针事件
 * （stopPropagation，不进工具状态机；setViewport 与滚轮平移一致不入历史）。
 * 画布尺寸经实例注册表查询（多实例正确，无 document 兜底）。
 */
export function Minimap() {
  const open = useEditorStore((s) => s.minimapOpen);
  const setMinimapOpen = useEditorStore((s) => s.setMinimapOpen);
  const nodes = useEditorStore((s) => currentPage(s.state).nodes);
  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);
  const api = useEditorStoreApi();
  const [pan, setPan] = useState<PanSession | null>(null);

  if (!open) return null;

  // hidden 节点（v4）不计入内容 bbox 也不渲染 rect
  const list = Object.values(nodes).filter((n) => !n.hidden);
  const content = list.length > 0 ? unionBBox(list.map(nodeBBox)) : EMPTY_CONTENT;
  const scale = Math.min((W - PAD * 2) / content.width, (H - PAD * 2) / content.height);
  const ox = PAD + (W - PAD * 2 - content.width * scale) / 2;
  const oy = PAD + (H - PAD * 2 - content.height * scale) / 2;
  const mapX = (x: number) => ox + (x - content.x) * scale;
  const mapY = (y: number) => oy + (y - content.y) * scale;
  const toWorld = (mx: number, my: number) => ({
    x: content.x + (mx - ox) / scale,
    y: content.y + (my - oy) / scale,
  });

  const canvasRect = () =>
    getInstanceRoot(api)?.querySelector('[data-testid="canvas"]')?.getBoundingClientRect() ?? null;
  const r = canvasRect();
  const vw = {
    x: viewport.x,
    y: viewport.y,
    width: r ? r.width / viewport.zoom : 0,
    height: r ? r.height / viewport.zoom : 0,
  };

  const local = (e: React.PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { mx: e.clientX - rect.left, my: e.clientY - rect.top };
  };

  const inViewRect = (mx: number, my: number) =>
    mx >= mapX(vw.x) && mx <= mapX(vw.x + vw.width) && my >= mapY(vw.y) && my <= mapY(vw.y + vw.height);

  return (
    <div
      data-testid="minimap"
      className="absolute right-2 bottom-2"
      style={{
        background: 'var(--bg-raised)',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-l)',
        boxShadow: 'var(--shadow-float)',
        zIndex: 10,
      }}
    >
      {/* 右上角关闭（v0.6 M4）：16×16 小按钮，等效底栏导航图 toggle 关 */}
      <button
        type="button"
        data-testid="minimap-close"
        aria-label="关闭导航图"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setMinimapOpen(false)}
        className="absolute top-1 right-1 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded-s text-caption text-secondary transition-colors duration-[var(--dur-fast)] outline-none hover:bg-hover hover:text-primary focus-visible:shadow-focus"
      >
        ×
      </button>
      <svg
        width={W}
        height={H}
        onPointerDown={(e) => {
          e.stopPropagation();
          const { mx, my } = local(e);
          if (inViewRect(mx, my)) {
            // 合成指针事件/极老浏览器 setPointerCapture 可能抛 NotFoundError：拖拽降级为仅 press 停留期间可拖
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* 无捕获也可继续：move 由 svg 自身接收 */
            }
            setPan({ px: mx, py: my, vx: viewport.x, vy: viewport.y });
          } else {
            // 点击背景：视口居中到该点（zoom 不变）
            const w = toWorld(mx, my);
            setViewport({ x: w.x - vw.width / 2, y: w.y - vw.height / 2, zoom: viewport.zoom });
          }
        }}
        onPointerMove={(e) => {
          if (!pan) return;
          e.stopPropagation();
          const { mx, my } = local(e);
          setViewport({
            x: pan.vx + (mx - pan.px) / scale,
            y: pan.vy + (my - pan.py) / scale,
            zoom: viewport.zoom,
          });
        }}
        onPointerUp={() => setPan(null)}
      >
        {/* 视口底色在节点之下：缩小时色块比内容大，盖在上面会把白底形状淹没 */}
        <rect
          x={mapX(vw.x)}
          y={mapY(vw.y)}
          width={Math.max(2, vw.width * scale)}
          height={Math.max(2, vw.height * scale)}
          fill="var(--accent)"
          fillOpacity={0.18}
          stroke="none"
          pointerEvents="none"
        />
        {list.map((n) => (
          <rect
            key={n.id}
            x={mapX(n.x)}
            y={mapY(n.y)}
            width={Math.max(1, n.width * scale)}
            height={Math.max(1, n.height * scale)}
            fill={n.fill === 'none' ? 'var(--text-primary)' : n.fill}
            fillOpacity={n.fill === 'none' ? 0.25 : 0.9}
            stroke="var(--text-secondary)"
            strokeWidth={1}
            pointerEvents="none"
          />
        ))}
        <rect
          data-testid="minimap-viewport"
          x={mapX(vw.x)}
          y={mapY(vw.y)}
          width={Math.max(2, vw.width * scale)}
          height={Math.max(2, vw.height * scale)}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={1.5}
          style={{ cursor: pan ? 'grabbing' : 'grab' }}
        />
      </svg>
    </div>
  );
}
