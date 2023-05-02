import type { ShapeNode } from '../model/types';
import { nodeBBox, unionBBox } from './bbox';

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

export interface NodeUpdate {
  id: string;
  attrs: Partial<ShapeNode>;
}

const EPS = 1e-9;

function targetCoord(mode: AlignMode, union: { x: number; y: number; width: number; height: number }): number {
  switch (mode) {
    case 'left': return union.x;
    case 'right': return union.x + union.width;
    case 'centerX': return union.x + union.width / 2;
    case 'top': return union.y;
    case 'bottom': return union.y + union.height;
    case 'centerY': return union.y + union.height / 2;
  }
}

/** 多选对齐：以所有节点整体包围盒为参照，返回需要更新的位置（不含未移动节点） */
export function alignNodes(nodes: ShapeNode[], mode: AlignMode): NodeUpdate[] {
  if (nodes.length < 2) return [];
  const union = unionBBox(nodes.map(nodeBBox));
  const target = targetCoord(mode, union);
  const updates: NodeUpdate[] = [];

  for (const n of nodes) {
    let x = n.x;
    let y = n.y;
    switch (mode) {
      case 'left': x = target; break;
      case 'right': x = target - n.width; break;
      case 'centerX': x = target - n.width / 2; break;
      case 'top': y = target; break;
      case 'bottom': y = target - n.height; break;
      case 'centerY': y = target - n.height / 2; break;
    }
    if (Math.abs(x - n.x) > EPS || Math.abs(y - n.y) > EPS) {
      updates.push({ id: n.id, attrs: mode === 'left' || mode === 'right' || mode === 'centerX' ? { x } : { y } });
    }
  }
  return updates;
}

/** 多选分布：按轴心排序，固定两端节点，中间节点按间隙等距分布 */
export function distributeNodes(nodes: ShapeNode[], axis: 'h' | 'v'): NodeUpdate[] {
  if (nodes.length < 3) return [];

  const isH = axis === 'h';
  const pos = (n: ShapeNode) => (isH ? n.x : n.y);
  const size = (n: ShapeNode) => (isH ? n.width : n.height);
  const sorted = [...nodes].sort((a, b) => pos(a) + size(a) / 2 - (pos(b) + size(b) / 2));

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = pos(last) + size(last) - pos(first);
  const totalSize = sorted.reduce((sum, n) => sum + size(n), 0);
  const gap = (span - totalSize) / (sorted.length - 1);

  const updates: NodeUpdate[] = [];
  let cursor = pos(first) + size(first) + gap;
  for (const n of sorted.slice(1, -1)) {
    if (Math.abs(cursor - pos(n)) > EPS) {
      updates.push({ id: n.id, attrs: isH ? { x: cursor } : { y: cursor } });
    }
    cursor += size(n) + gap;
  }
  return updates;
}
