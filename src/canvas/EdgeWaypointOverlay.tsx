import { useEditorStore } from '../store/editorStore';
import { currentPage } from '../core/state/initial';
import { endpointFloat, nodeBBox } from '../core/geometry/bbox';
import { routeWithWaypoints, segmentMidpoints } from '../core/geometry/waypoints';

/**
 * 选中单条边时的 waypoint 编辑浮层：
 * - 每个已有 waypoint 一个菱形 handle（data-waypoint-edge/data-waypoint-index，拖动移动、双击删除）
 * - 每个逻辑段中点一个半透明小圆（data-edge-mid/data-seg-index，拖动=在该段插入 waypoint）
 * - 边路径首末点各一个方形端点 handle（data-edge-endpoint/data-end，拖动=重连该端点）
 * 渲染在 viewport 变换的 <g> 内，坐标为世界坐标，视觉尺寸除以 zoom 保持恒定。
 */
export function EdgeWaypointOverlay() {
  const zoom = useEditorStore((s) => s.viewport.zoom);
  const edge = useEditorStore((s) => {
    const sel = s.state.selection;
    if (sel.edgeIds.length !== 1) return null;
    return currentPage(s.state).edges[sel.edgeIds[0]] ?? null;
  });
  const nodes = useEditorStore((s) => currentPage(s.state).nodes);
  if (!edge) return null;
  const source = nodes[edge.source.nodeId];
  const target = nodes[edge.target.nodeId];
  if (!source || !target) return null;
  const pts = routeWithWaypoints(
    { bbox: nodeBBox(source), anchor: edge.source.anchor, float: endpointFloat(edge.source) },
    { bbox: nodeBBox(target), anchor: edge.target.anchor, float: endpointFloat(edge.target) },
    edge.waypoints,
  );
  const mids = segmentMidpoints(pts, edge.waypoints);
  const r = 5 / zoom;
  const endpoints = [
    { end: 'source' as const, p: pts[0] },
    { end: 'target' as const, p: pts[pts.length - 1] },
  ];
  return (
    <g>
      {endpoints.map(({ end, p }) => (
        <rect
          key={end}
          x={p.x - r}
          y={p.y - r}
          width={r * 2}
          height={r * 2}
          fill="var(--canvas-bg)"
          stroke="var(--accent)"
          strokeWidth={1 / zoom}
          style={{ cursor: 'crosshair' }}
          data-edge-endpoint={edge.id}
          data-end={end}
        />
      ))}
      {mids.map((p, i) => (
        <circle
          key={`m${i}`}
          cx={p.x}
          cy={p.y}
          r={4 / zoom}
          fill="var(--accent)"
          fillOpacity={0.5}
          style={{ cursor: 'crosshair' }}
          data-edge-mid={edge.id}
          data-seg-index={i}
        />
      ))}
      {edge.waypoints.map((p, i) => (
        <rect
          key={`w${i}`}
          x={p.x - r}
          y={p.y - r}
          width={r * 2}
          height={r * 2}
          transform={`rotate(45 ${p.x} ${p.y})`}
          fill="var(--accent)"
          stroke="var(--canvas-bg)"
          strokeWidth={1 / zoom}
          style={{ cursor: 'move' }}
          data-waypoint-edge={edge.id}
          data-waypoint-index={i}
        />
      ))}
    </g>
  );
}
