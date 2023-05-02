import type { Edge, ShapeNode } from './types';
import type { Step } from '../state/transaction';

/** 节点参与格式刷的样式键（不含 id/几何/文本内容） */
export const NODE_STYLE_KEYS = ['fill', 'stroke', 'strokeWidth', 'fontSize'] as const;
/** 边参与格式刷的样式键 */
export const EDGE_STYLE_KEYS = ['stroke', 'strokeWidth', 'dash', 'arrowStart', 'arrowEnd', 'lineStyle'] as const;

/** 保留 style 中属于 keys 的键：跨类应用（如边样式刷节点）时过滤不适用字段 */
export function filterStyle<T>(style: Record<string, unknown>, keys: readonly (keyof T & string)[]): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in style) out[k] = style[k];
  return out as Partial<T>;
}

/** 按实体类别取样式键子集：边（含 source 字段）取边键，否则取节点键 */
export function pickStyle(n: ShapeNode | Edge): Partial<ShapeNode & Edge> {
  const keys: readonly string[] = 'source' in n ? EDGE_STYLE_KEYS : NODE_STYLE_KEYS;
  const src = n as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  // undefined 守卫：缺字段实体（如旧数据无 fontSize）不产出 undefined 键，
  // 避免刷样式时把 undefined 写进目标节点
  for (const k of keys) if (src[k] !== undefined) out[k] = src[k];
  return out as Partial<ShapeNode & Edge>;
}

/** 对每个 id 生成 updateNode 步骤；attrs 限定节点样式键（跨类样式自动取交集） */
export function applyStyleSteps(pageId: string, ids: string[], style: Record<string, unknown>): Step[] {
  const attrs = filterStyle<Omit<ShapeNode, 'id'>>(style, NODE_STYLE_KEYS);
  return ids.map((id) => ({ kind: 'updateNode', pageId, id, attrs }));
}
