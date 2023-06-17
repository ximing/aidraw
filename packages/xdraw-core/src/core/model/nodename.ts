import type { ShapeNode } from './types';
import { getShape, hasShape } from '../shapes/registry';

/** 文本节点自动名的首行截断长度（超出补省略号） */
const MAX_TEXT_LEN = 12;

/**
 * 图层面板显示名：用户重命名 > 文本节点首行（截断 12 字符）> 形状注册表 label > type 兜底。
 * 未注册 type 走 hasShape 守卫（getShape 对未知 type 抛错）。
 */
export function nodeDisplayName(node: ShapeNode): string {
  if (node.name) return node.name;
  if (node.type === 'text' && node.text) {
    const firstLine = node.text.split('\n')[0]?.trim() ?? '';
    if (firstLine) {
      return firstLine.length > MAX_TEXT_LEN ? `${firstLine.slice(0, MAX_TEXT_LEN)}…` : firstLine;
    }
  }
  return hasShape(node.type) ? getShape(node.type).label : node.type;
}
