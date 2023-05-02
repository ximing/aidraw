import type { ShapeNode, AnchorPosition, EdgeEndpoint, Point } from '../model/types';

export interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function nodeBBox(node: Pick<ShapeNode, 'x' | 'y' | 'width' | 'height'>): BBox {
  return { x: node.x, y: node.y, width: node.width, height: node.height };
}

export function unionBBox(boxes: BBox[]): BBox {
  if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** 零面积重叠（仅边缘相接或退化零尺寸盒）不算相交 */
export function bboxIntersects(a: BBox, b: BBox): boolean {
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) return false;
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** 判断盒是否包含另一个盒，或盒是否包含某点（含边界） */
export function bboxContains(outer: BBox, inner: BBox): boolean;
export function bboxContains(outer: BBox, p: Point): boolean;
export function bboxContains(outer: BBox, arg: BBox | Point): boolean {
  if ('width' in arg) {
    return (
      arg.x >= outer.x &&
      arg.y >= outer.y &&
      arg.x + arg.width <= outer.x + outer.width &&
      arg.y + arg.height <= outer.y + outer.height
    );
  }
  return (
    arg.x >= outer.x &&
    arg.x <= outer.x + outer.width &&
    arg.y >= outer.y &&
    arg.y <= outer.y + outer.height
  );
}

/** 浮动锚点相对坐标（0-1，相对盒宽高） */
export interface FloatAnchor {
  fx: number;
  fy: number;
}

/** (fx,fy) 最接近的盒边：比较 fx/1-fx/fy/1-fy 取最小；平局按 left→right→top→bottom 优先 */
function nearestEdge(fx: number, fy: number): AnchorPosition {
  const dists: [AnchorPosition, number][] = [
    ['left', fx],
    ['right', 1 - fx],
    ['top', fy],
    ['bottom', 1 - fy],
  ];
  let best: AnchorPosition = 'left';
  let min = Infinity;
  for (const [edge, d] of dists) {
    if (d < min) {
      min = d;
      best = edge;
    }
  }
  return best;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/** EdgeEndpoint 的 fx/fy 转 FloatAnchor；缺任一分量视为无浮动锚点 */
export function endpointFloat(ep: EdgeEndpoint): FloatAnchor | undefined {
  return ep.fx !== undefined && ep.fy !== undefined ? { fx: ep.fx, fy: ep.fy } : undefined;
}

/**
 * 世界坐标落点吸附盒边框：fx/fy 取相对位置（clamp 到 [0,1]），
 * 最接近边界的坐标贴到 0 或 1，anchor 取该边。connect/reconnect 落在节点本体时生成浮动端点用。
 */
export function snapToBorder(b: BBox, world: Point): { anchor: AnchorPosition; fx: number; fy: number } {
  const fx = clamp01((world.x - b.x) / b.width);
  const fy = clamp01((world.y - b.y) / b.height);
  switch (nearestEdge(fx, fy)) {
    case 'left':
      return { anchor: 'left', fx: 0, fy };
    case 'right':
      return { anchor: 'right', fx: 1, fy };
    case 'top':
      return { anchor: 'top', fx, fy: 0 };
    case 'bottom':
      return { anchor: 'bottom', fx, fy: 1 };
  }
}

/** 盒四边中点：top/right/bottom/left 锚点坐标；有 float 时把 (fx,fy) 投影到最近边框取精确点 */
export function anchorPoint(b: BBox, anchor: AnchorPosition, float?: FloatAnchor): Point {
  if (float) {
    const px = b.x + float.fx * b.width;
    const py = b.y + float.fy * b.height;
    switch (nearestEdge(float.fx, float.fy)) {
      case 'left':
        return { x: b.x, y: py };
      case 'right':
        return { x: b.x + b.width, y: py };
      case 'top':
        return { x: px, y: b.y };
      case 'bottom':
        return { x: px, y: b.y + b.height };
    }
  }
  switch (anchor) {
    case 'top':
      return { x: b.x + b.width / 2, y: b.y };
    case 'right':
      return { x: b.x + b.width, y: b.y + b.height / 2 };
    case 'bottom':
      return { x: b.x + b.width / 2, y: b.y + b.height };
    case 'left':
      return { x: b.x, y: b.y + b.height / 2 };
  }
}
