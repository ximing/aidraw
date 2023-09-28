import type { Point, Viewport } from '../store/viewport';
import { GRID_SIZE, screenToWorld, worldToScreen } from '../store/viewport';

/** 与画布投放一致：指针落在形状中心，左上角按网格吸附（吸附关时原样） */
export function placedOrigin(
  world: Point,
  width: number,
  height: number,
  snapToGrid: boolean,
): Point {
  const snap = (v: number) => (snapToGrid ? Math.round(v / GRID_SIZE) * GRID_SIZE : v);
  return { x: snap(world.x - width / 2), y: snap(world.y - height / 2) };
}

export interface CanvasScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 拖拽幽灵的屏幕盒：尺寸 = 形状默认宽高 × 缩放，与投放后的节点一样大。
 * 指针在画布内时，位置用和 onDrop 相同的中心落点 + 网格吸附，避免松手后跳一格。
 * 指针在画布外时只保证尺寸，中心跟指针。
 */
export function ghostScreenBox(
  client: Point,
  size: { width: number; height: number },
  viewport: Viewport,
  snapToGrid: boolean,
  canvas: CanvasScreenRect | null,
): { left: number; top: number; width: number; height: number } {
  const width = size.width * viewport.zoom;
  const height = size.height * viewport.zoom;
  if (
    canvas &&
    canvas.width > 0 &&
    canvas.height > 0 &&
    client.x >= canvas.left &&
    client.y >= canvas.top &&
    client.x <= canvas.left + canvas.width &&
    client.y <= canvas.top + canvas.height
  ) {
    const world = screenToWorld(viewport, client.x - canvas.left, client.y - canvas.top);
    const origin = placedOrigin(world, size.width, size.height, snapToGrid);
    const screen = worldToScreen(viewport, origin.x, origin.y);
    return { left: canvas.left + screen.x, top: canvas.top + screen.y, width, height };
  }
  return { left: client.x - width / 2, top: client.y - height / 2, width, height };
}
