import type { SVGProps } from 'react';
import type { ShapeNode } from '../core/model/types';
import type { ShapeRenderSpec } from '../core/shapes/types';

/**
 * 唯一的 ShapeRenderSpec → React SVG 消费点（NodeView / ShapeLibrary 共用）。
 * rest 为 fill/stroke/strokeWidth/data-node-id 等透传属性。
 * node 仅 image 分支需要（取 dataUrl）；缩略图等无 node 场景 image 渲染 null。
 */
export function ShapeGlyph({ spec, node, ...rest }: { spec: ShapeRenderSpec; node?: ShapeNode } & Record<string, unknown>) {
  // SVGAttributes 对所有 svg 元素结构一致；Omit ref 避免元素间 ref 类型不变性问题
  const attrs = rest as Omit<SVGProps<SVGElement>, 'ref'>;
  switch (spec.kind) {
    case 'rect':
      return <rect x={spec.x} y={spec.y} width={spec.width} height={spec.height} rx={spec.rx} {...attrs} />;
    case 'ellipse':
      return <ellipse cx={spec.cx} cy={spec.cy} rx={spec.rx} ry={spec.ry} {...attrs} />;
    case 'polygon':
      return <polygon points={spec.points} {...attrs} />;
    case 'path':
      return <path d={spec.d} {...attrs} />;
    case 'image':
      // image 无 fill/stroke：hit 区域即元素本身，选中态由 SelectionOverlay 负责
      return node?.image ? (
        <image
          href={node.image.dataUrl}
          x={spec.x}
          y={spec.y}
          width={spec.width}
          height={spec.height}
          preserveAspectRatio="none"
          data-node-id={node.id}
        />
      ) : null;
  }
}
