import type { DiagramDoc, Edge, ShapeNode } from './types';

export const DOC_VERSION = 4;

/**
 * 把任意版本文档补全为当前 schema（v4）默认值。
 * 幂等：已是 v4 的输入原样返回（引用相等）。
 * v3 新增：locked / lineHeight / listType（image.crop 可选，无需补默认）。
 * v4 新增：hidden（name 可选，缺席不补默认）。
 */
export function migrateDoc(raw: DiagramDoc): DiagramDoc {
  const doc = raw as Partial<DiagramDoc> & { pages: DiagramDoc['pages'] };
  if (doc.version === DOC_VERSION && typeof doc.name === 'string') return raw;
  return {
    version: DOC_VERSION,
    name: typeof doc.name === 'string' ? doc.name : '未命名文档',
    pages: doc.pages.map((p) => ({
      ...p,
      nodes: Object.fromEntries(Object.entries(p.nodes).map(([k, n]) => [k, {
        rotation: 0,
        textAlign: 'center' as const,
        textStyles: [],
        locked: false,
        lineHeight: 1.2,
        listType: 'none' as const,
        hidden: false,
        ...(n as Partial<ShapeNode>),
      }])) as Record<string, ShapeNode>,
      edges: Object.fromEntries(Object.entries(p.edges).map(([k, e]) => [k, {
        waypoints: [], lineStyle: 'orthogonal' as const, dash: false, arrowStart: false, ...(e as Partial<Edge>),
      }])) as Record<string, Edge>,
    })),
  };
}
