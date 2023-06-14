import { useEditorStore } from '../editor/context';
import type { Guide } from '../core/geometry/guides';

/** 对齐参考线贯穿画布的世界坐标跨度（SVG 视口自动裁剪） */
const SPAN = 1_000_000;

/** 等间距指示：只画间隙段 + gap 数值标签（11px 屏幕恒定，按 zoom 换算进世界坐标系） */
function SpacingGuide({ g, zoom }: { g: Guide; zoom: number }) {
  const from = g.from ?? 0;
  const to = g.to ?? 0;
  const mid = (from + to) / 2;
  // axis 'v' = x 轴吸附：间隙段为横线（y=pos）；axis 'h' 反之
  const [x1, y1, x2, y2] = g.axis === 'v' ? [from, g.pos, to, g.pos] : [g.pos, from, g.pos, to];
  const [tx, ty] = g.axis === 'v' ? [mid, g.pos - 4 / zoom] : [g.pos + 4 / zoom, mid];
  return (
    <g>
      <line data-guide-kind="spacing" x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--guide)" strokeWidth={1 / zoom} />
      {g.gap !== undefined && (
        <text data-guide-label x={tx} y={ty} fontSize={11 / zoom} fill="var(--guide)" textAnchor="middle">
          {Math.round(g.gap)}
        </text>
      )}
    </g>
  );
}

/** 智能对齐参考线：拖动/缩放命中时画红线（在世界坐标系 <g> 内渲染）；等间距指示只画间隙段 */
export function AlignmentGuides() {
  const guides = useEditorStore((s) => s.guides);
  const zoom = useEditorStore((s) => s.viewport.zoom);
  if (guides.length === 0) return null;
  return (
    <g pointerEvents="none">
      {guides.map((g, i) =>
        g.kind === 'spacing' ? (
          <SpacingGuide key={i} g={g} zoom={zoom} />
        ) : g.axis === 'v' ? (
          <line
            key={i}
            data-guide-kind="align"
            x1={g.pos}
            y1={-SPAN}
            x2={g.pos}
            y2={SPAN}
            stroke="var(--guide)"
            strokeWidth={1 / zoom}
          />
        ) : (
          <line
            key={i}
            data-guide-kind="align"
            x1={-SPAN}
            y1={g.pos}
            x2={SPAN}
            y2={g.pos}
            stroke="var(--guide)"
            strokeWidth={1 / zoom}
          />
        ),
      )}
    </g>
  );
}
