/** 开放的形状类型（v2 起由形状注册表扩展，不再局限于内置 4 种） */
export type ShapeType = string;
export type AnchorPosition = 'top' | 'right' | 'bottom' | 'left';
export type HandlePosition = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export type LineStyle = 'orthogonal' | 'straight' | 'curved';
export interface Point { x: number; y: number }

/** 文本局部样式区间（[start, end) 字符下标） */
export interface TextRange {
  start: number; end: number;
  bold?: boolean; italic?: boolean; fontSize?: number; color?: string;
}

export interface ShapeNode {
  id: string; type: ShapeType;
  x: number; y: number; width: number; height: number;
  fill: string; stroke: string; strokeWidth: number;
  text: string; fontSize: number;
  groupId: string | null;
  rotation: number;                       // 0-360,绕中心
  textAlign: 'left' | 'center' | 'right';
  textStyles: TextRange[];
  image?: { dataUrl: string; naturalWidth: number; naturalHeight: number };
}
/** fx/fy：可选浮动锚点，0-1 相对节点 bbox 宽高；与 anchor 共存，anchor 记录最近边供路由方向 */
export interface EdgeEndpoint { nodeId: string; anchor: AnchorPosition; fx?: number; fy?: number }
export interface Edge {
  id: string; source: EdgeEndpoint; target: EdgeEndpoint;
  stroke: string; strokeWidth: number; arrowEnd: boolean; label: string;
  waypoints: Point[];
  lineStyle: LineStyle;
  dash: boolean;
  arrowStart: boolean;
}
export interface Page {
  id: string; name: string;
  nodes: Record<string, ShapeNode>;
  edges: Record<string, Edge>;
  nodeOrder: string[];   // z 序，先绘制在前
  edgeOrder: string[];
}
export interface DiagramDoc { version: number; name: string; pages: Page[] }
export interface Selection { nodeIds: string[]; edgeIds: string[] }
export interface EditorState {
  doc: DiagramDoc;
  selection: Selection;
  meta: { currentPageId: string };
}
