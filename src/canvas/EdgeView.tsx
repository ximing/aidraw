import type { Edge } from '../core/model/types';
import { useEditorStore } from '../store/editorStore';
import { currentPage } from '../core/state/initial';
import { endpointFloat, nodeBBox } from '../core/geometry/bbox';
import { edgePath, routeWithWaypoints } from '../core/geometry/waypoints';

export function EdgeView({ edge }: { edge: Edge }) {
  const nodes = useEditorStore((s) => currentPage(s.state).nodes);
  const selected = useEditorStore((s) => s.state.selection.edgeIds.includes(edge.id));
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
  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={selected ? 'var(--accent)' : edge.stroke}
        strokeWidth={edge.strokeWidth}
        markerEnd={edge.arrowEnd ? 'url(#arrow)' : undefined}
        pointerEvents="none"
      />
      {/* 透明命中层：加宽可点区域，走 resolveHit 的 data-edge-id 分支 */}
      <path d={d} fill="none" stroke="transparent" strokeWidth={12} data-edge-id={edge.id} />
    </g>
  );
}
