import type { AnchorPosition, ShapeNode } from '../core/model/types';
import { useEditorStore } from '../store/editorStore';
import { anchorPoint, nodeBBox } from '../core/geometry/bbox';
import { getShape } from '../core/shapes/registry';
import { ShapeGlyph } from './ShapeGlyph';

const ANCHORS: AnchorPosition[] = ['top', 'right', 'bottom', 'left'];

export function NodeView({ node, showAnchors = false }: { node: ShapeNode; showAnchors?: boolean }) {
  // 编辑期间画布文本交给 TextEditOverlay 渲染，避免与浮层文字重影
  const editing = useEditorStore((s) => s.editingNodeId === node.id);
  const zoom = useEditorStore((s) => s.viewport.zoom);
  const shapeProps = {
    'data-node-id': node.id,
    fill: node.fill,
    stroke: node.stroke,
    strokeWidth: node.strokeWidth,
  } as const;
  // 未注册 type 在此抛错，由上层 ErrorBoundary 兜底
  const spec = getShape(node.type).render(node);
  const cx = node.x + node.width / 2, cy = node.y + node.height / 2;
  return (
    // rotation 绕节点中心：text/锚点随形状一起转（旋转 0 时省略 transform，导出 SVG 同规）
    <g transform={node.rotation ? `rotate(${node.rotation} ${cx} ${cy})` : undefined}>
      <ShapeGlyph spec={spec} node={node} {...shapeProps} />
      {node.text && !editing && (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={node.fontSize}
          data-node-id={node.id}
          fill="var(--text)"
          pointerEvents={node.type === 'text' ? 'visiblePainted' : 'none'}>
          {node.text.split('\n').map((line, i) => (
            <tspan key={i} x={cx} dy={i === 0 ? 0 : node.fontSize * 1.2}>{line}</tspan>
          ))}
        </text>
      )}
      {showAnchors &&
        ANCHORS.map((pos) => {
          const p = anchorPoint(nodeBBox(node), pos);
          return (
            <circle
              key={pos}
              data-anchor={pos}
              data-anchor-node={node.id}
              cx={p.x}
              cy={p.y}
              r={4 / zoom}
              fill="var(--accent)"
              fillOpacity={0.6}
              stroke="var(--panel-bg)"
              strokeWidth={1 / zoom}
              style={{ cursor: 'crosshair' }}
            />
          );
        })}
    </g>
  );
}
