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

/** 图片裁剪源矩形：相对原图尺寸的 0-1 分数（JSON 安全）；缺省 = 整图 */
export interface CropRect { x: number; y: number; width: number; height: number }

export interface ShapeNode {
  id: string; type: ShapeType;
  x: number; y: number; width: number; height: number;
  fill: string; stroke: string; strokeWidth: number;
  text: string; fontSize: number;
  groupId: string | null;
  rotation: number;                       // 0-360,绕中心
  textAlign: 'left' | 'center' | 'right';
  textStyles: TextRange[];
  /** 锁定：可选中不可改（移动/缩放/旋转/文字编辑/删除被禁；v3 起） */
  locked: boolean;
  /** 隐藏：不渲染、画布不可命中/框选/全选、不作吸附参照、不进导出（v4 起）；
   *  与 locked 正交——图层面板可见可选中，属性照常可编辑 */
  hidden: boolean;
  /** 用户重命名（图层面板显示名）；可选——仅重命名后写入，缺省由 UI 按类型兜底 */
  name?: string;
  /** 行距倍数（相对 fontSize；v3 起，旧文档迁移补 1.2） */
  lineHeight: number;
  /** 行级列表前缀（渲染态，不进 text；v3 起） */
  listType: 'none' | 'bullet' | 'number';
  image?: { dataUrl: string; naturalWidth: number; naturalHeight: number; crop?: CropRect };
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
