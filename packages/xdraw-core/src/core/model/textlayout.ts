// 文本排版纯函数：行高与行级列表前缀。NodeView / TextEditOverlay / 导出 SVG 三处共用，
// 保证画布渲染与导出逐字一致。
import type { ShapeNode } from './types';

/** 行高（世界单位）：fontSize × lineHeight（v3 起 lineHeight 为节点字段，旧默认 1.2） */
export function lineDy(node: Pick<ShapeNode, 'fontSize' | 'lineHeight'>): number {
  return node.fontSize * node.lineHeight;
}

/**
 * 行级列表前缀（渲染态，不进 node.text，textStyles 区间不受影响）：
 * none → ''；bullet → '• '；number → '1. ' / '2. ' …（按行号，不缩进不嵌套）。
 */
export function linePrefix(listType: ShapeNode['listType'], lineIndex: number): string {
  switch (listType) {
    case 'bullet':
      return '• ';
    case 'number':
      return `${lineIndex + 1}. `;
    default:
      return '';
  }
}
