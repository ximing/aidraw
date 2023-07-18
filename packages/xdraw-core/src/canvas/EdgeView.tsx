import type { Edge } from '../core/model/types';
import { useEditorStore } from '../editor/context';
import { currentPage } from '../core/state/initial';
import { endpointFloat, nodeBBox } from '../core/geometry/bbox';
import { edgePath, pathMidpoint, routeWithWaypoints } from '../core/geometry/waypoints';

export function EdgeView({ edge }: { edge: Edge }) {
  const nodes = useEditorStore((s) => currentPage(s.state).nodes);
  const selected = useEditorStore((s) => s.state.selection.edgeIds.includes(edge.id));
  // 标签编辑期间画布文本交给 TextEditOverlay 渲染，避免与浮层文字重影
  const editing = useEditorStore((s) => s.editingEdgeId === edge.id);
  const source = nodes[edge.source.nodeId];
  const target = nodes[edge.target.nodeId];
  // 端点节点被删（或瞬时不存在）时不渲染；级联删除会随后清掉这条边
  if (!source || !target) return null;
  const pts = routeWithWaypoints(
    { bbox: nodeBBox(source), anchor: edge.source.anchor, float: endpointFloat(edge.source) },
    { bbox: nodeBBox(target), anchor: edge.target.anchor, float: endpointFloat(edge.target) },
    edge.waypoints,
  );
  const d = edgePath(pts, edge.lineStyle);
  const mid = pathMidpoint(pts);
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={selected ? 'var(--accent)' : edge.stroke}
        strokeWidth={edge.strokeWidth}
        strokeDasharray={edge.dash ? '8 4' : undefined}
        markerStart={edge.arrowStart ? 'url(#arrow)' : undefined}
        markerEnd={edge.arrowEnd ? 'url(#arrow)' : undefined}
        pointerEvents="none"
      />
      {edge.label && !editing && (
        <text
          x={mid.x}
          y={mid.y}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={12}
          fill="var(--text-primary)"
          stroke="var(--bg-canvas)"
          strokeWidth={3}
          paintOrder="stroke"
          pointerEvents="none"
        >
          {edge.label.split('\n').map((line, i) => (
            <tspan key={i} x={mid.x} dy={i === 0 ? 0 : 12 * 1.2}>{line}</tspan>
          ))}
        </text>
      )}
      {/* 透明命中层：加宽可点区域，走 resolveHit 的 data-edge-id 分支 */}
      <path d={d} fill="none" stroke="transparent" strokeWidth={12} data-edge-id={edge.id} />
    </g>
  );
}
