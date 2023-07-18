import type { AnchorPosition, ShapeNode } from '../core/model/types';
import { useEditorStore } from '../editor/context';
import { anchorPoint, nodeBBox } from '../core/geometry/bbox';
import { segmentTextLines } from '../core/model/textstyle';
import { lineDy, linePrefix } from '../core/model/textlayout';
import { getShape, hasShape } from '../core/shapes/registry';
import { ShapeGlyph } from './ShapeGlyph';

const ANCHORS: AnchorPosition[] = ['top', 'right', 'bottom', 'left'];

/** 未注册 type 的占位渲染：灰色虚线矩形 + 居中「?」。坏数据不击穿渲染层，且保留 data-node-id 命中以便选中后删除 */
function UnknownShapeGlyph({ node }: { node: ShapeNode }) {
  return (
    <g data-shape-fallback>
      <rect
        data-node-id={node.id}
        x={node.x}
        y={node.y}
        width={node.width}
        height={node.height}
        fill="none"
        stroke="var(--text-primary)"
        strokeOpacity={0.4}
        strokeWidth={1.5}
        strokeDasharray="6 4"
      />
      <text
        x={node.x + node.width / 2}
        y={node.y + node.height / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={Math.min(node.width, node.height) * 0.5}
        fill="var(--text-primary)"
        fillOpacity={0.5}
        pointerEvents="none"
      >
        ?
      </text>
    </g>
  );
}

/** 与 export.ts textAnchor 同规：textAlign → 锚点 x 与 textAnchor */
function textAnchorOf(node: ShapeNode): { x: number; anchor: 'start' | 'middle' | 'end' } {
  if (node.textAlign === 'left') return { x: node.x + 6, anchor: 'start' };
  if (node.textAlign === 'right') return { x: node.x + node.width - 6, anchor: 'end' };
  return { x: node.x + node.width / 2, anchor: 'middle' };
}

/** 富文本：行首 tspan 带 x/dy（行高 fontSize×lineHeight），行内续段仅带样式；空行补占位 tspan。
 *  listType 非 none 时每行加渲染态前缀 tspan（• / 1.）——不进 node.text，textStyles 区间不受影响；
 *  居中/右对齐时前缀参与行宽（与导出 SVG 同规） */
function NodeText({ node }: { node: ShapeNode }) {
  const { x: ax, anchor } = textAnchorOf(node);
  const cy = node.y + node.height / 2;
  return (
    <text x={ax} y={cy} textAnchor={anchor} dominantBaseline="central" fontSize={node.fontSize}
      data-node-id={node.id}
      fill="var(--text-primary)"
      pointerEvents={node.type === 'text' ? 'visiblePainted' : 'none'}>
      {segmentTextLines(node.text, node.textStyles).map((segs, i) => {
        const pos = { x: ax, dy: i === 0 ? 0 : lineDy(node) } as const;
        const prefix = linePrefix(node.listType, i);
        if (segs.length === 0 && !prefix) return <tspan key={i} {...pos} />;
        return [
          prefix ? (
            <tspan key={`${i}:p`} {...pos} data-list-prefix>
              {prefix}
            </tspan>
          ) : null,
          ...segs.map((s, j) => (
            <tspan key={`${i}:${j}`} {...(j === 0 && !prefix ? pos : {})}
              fontWeight={s.style.bold ? 'bold' : undefined}
              fontStyle={s.style.italic ? 'italic' : undefined}
              fontSize={s.style.fontSize}
              fill={s.style.color}>
              {s.text}
            </tspan>
          )),
        ];
      })}
    </text>
  );
}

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
  // 未注册 type（如外部导入的坏数据）渲染占位 fallback，不抛错——否则 ErrorBoundary 会击穿整个 App 且刷新后死循环
  const spec = hasShape(node.type) ? getShape(node.type).render(node) : null;
  const cx = node.x + node.width / 2, cy = node.y + node.height / 2;
  return (
    // rotation 绕节点中心：text/锚点随形状一起转（旋转 0 时省略 transform，导出 SVG 同规）
    <g transform={node.rotation ? `rotate(${node.rotation} ${cx} ${cy})` : undefined}>
      {spec ? <ShapeGlyph spec={spec} node={node} {...shapeProps} /> : <UnknownShapeGlyph node={node} />}
      {node.text && !editing && <NodeText node={node} />}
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
              stroke="var(--bg-panel)"
              strokeWidth={1 / zoom}
              style={{ cursor: 'crosshair' }}
            />
          );
        })}
    </g>
  );
}
