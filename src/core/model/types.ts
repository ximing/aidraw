export type ShapeType = 'rect' | 'ellipse' | 'diamond' | 'text';
export type AnchorPosition = 'top' | 'right' | 'bottom' | 'left';
export interface Point { x: number; y: number }

export interface ShapeNode {
  id: string; type: ShapeType;
  x: number; y: number; width: number; height: number;
  fill: string; stroke: string; strokeWidth: number;
  text: string; fontSize: number;
  groupId: string | null;
}
export interface EdgeEndpoint { nodeId: string; anchor: AnchorPosition }
export interface Edge {
  id: string; source: EdgeEndpoint; target: EdgeEndpoint;
  stroke: string; strokeWidth: number; arrowEnd: boolean; label: string;
}
export interface Page {
  id: string; name: string;
  nodes: Record<string, ShapeNode>;
  edges: Record<string, Edge>;
  nodeOrder: string[];   // z 序，先绘制在前
  edgeOrder: string[];
}
export interface DiagramDoc { pages: Page[] }
export interface Selection { nodeIds: string[]; edgeIds: string[] }
export interface EditorState {
  doc: DiagramDoc;
  selection: Selection;
  meta: { currentPageId: string };
}
