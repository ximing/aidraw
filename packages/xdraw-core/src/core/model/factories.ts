import type { DiagramDoc, Edge, EdgeEndpoint, Page, ShapeNode, ShapeType } from './types';
import { DOC_VERSION } from './migrate';
import { getShape } from '../shapes/registry';
import '../shapes/basic'; // 副作用导入：保证内置形状先于 createNode 注册
import '../shapes/flow';

export function createId(): string { return crypto.randomUUID(); }

/** 角度归一到 [0,360) */
export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** defaults 取自形状注册表；未注册 type 由 getShape 显式抛错 */
export function createNode(type: ShapeType, x: number, y: number, id = createId()): ShapeNode {
  const d = getShape(type).defaults;
  return { id, type, x, y, width: d.width, height: d.height, fill: d.fill, stroke: d.stroke,
    strokeWidth: d.strokeWidth, text: '', fontSize: 14, groupId: null, rotation: 0, textAlign: 'center', textStyles: [],
    locked: false, lineHeight: 1.2, listType: 'none', hidden: false };
}

/** 新边的外观。连线预览必须用同一套，过程中的线才和落下后的边一样 */
export const DEFAULT_EDGE_LOOK = {
  stroke: '#1e1e1e',
  strokeWidth: 2,
  arrowEnd: true,
  arrowStart: false,
  dash: false,
  lineStyle: 'orthogonal' as const,
};

export function createEdge(source: EdgeEndpoint, target: EdgeEndpoint, id = createId()): Edge {
  return { id, source, target, ...DEFAULT_EDGE_LOOK, label: '', waypoints: [] };
}

export function createPage(name: string, id = createId()): Page {
  return { id, name, nodes: {}, edges: {}, nodeOrder: [], edgeOrder: [] };
}

export function createDoc(name = '未命名文档'): DiagramDoc {
  return { version: DOC_VERSION, name, pages: [createPage('Page 1')] };
}
