import { useEditorStore } from '../store/editorStore';

/** 参考线贯穿画布的世界坐标跨度（SVG 视口自动裁剪） */
const SPAN = 1_000_000;

/** 智能对齐参考线：拖动/缩放命中时画贯穿画布的红线（在世界坐标系 <g> 内渲染） */
export function AlignmentGuides() {
  const guides = useEditorStore((s) => s.guides);
  const zoom = useEditorStore((s) => s.viewport.zoom);
  if (guides.length === 0) return null;
  return (
    <g pointerEvents="none">
      {guides.map((g, i) =>
        g.axis === 'v' ? (
          <line
            key={i}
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
