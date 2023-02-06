import type { ShapeNode, AnchorPosition, Point } from '../model/types';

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

/** 盒四边中点：top/right/bottom/left 锚点坐标 */
export function anchorPoint(b: BBox, anchor: AnchorPosition): Point {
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
