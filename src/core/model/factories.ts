import type { DiagramDoc, Edge, EdgeEndpoint, Page, ShapeNode, ShapeType } from './types';
import { DOC_VERSION } from './migrate';

export function createId(): string { return crypto.randomUUID(); }

export const SHAPE_DEFAULTS: Record<ShapeType, { width: number; height: number; fill: string; stroke: string }> = {
  rect: { width: 120, height: 80, fill: '#ffffff', stroke: '#1e1e1e' },
  ellipse: { width: 120, height: 80, fill: '#ffffff', stroke: '#1e1e1e' },
  diamond: { width: 120, height: 80, fill: '#ffffff', stroke: '#1e1e1e' },
  text: { width: 120, height: 32, fill: 'none', stroke: 'none' },
};

export function createNode(type: ShapeType, x: number, y: number, id = createId()): ShapeNode {
  const d = SHAPE_DEFAULTS[type];
  return { id, type, x, y, width: d.width, height: d.height, fill: d.fill, stroke: d.stroke,
    strokeWidth: 2, text: '', fontSize: 14, groupId: null, rotation: 0, textAlign: 'center', textStyles: [] };
}

export function createEdge(source: EdgeEndpoint, target: EdgeEndpoint, id = createId()): Edge {
  return { id, source, target, stroke: '#1e1e1e', strokeWidth: 2, arrowEnd: true, label: '',
    waypoints: [], lineStyle: 'orthogonal', dash: false, arrowStart: false };
}

export function createPage(name: string, id = createId()): Page {
  return { id, name, nodes: {}, edges: {}, nodeOrder: [], edgeOrder: [] };
}

export function createDoc(name = '未命名文档'): DiagramDoc {
  return { version: DOC_VERSION, name, pages: [createPage('Page 1')] };
}
