export interface Point { x: number; y: number }
export interface Viewport { x: number; y: number; zoom: number }

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;
export const GRID_SIZE = 10;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function screenToWorld(vp: Viewport, sx: number, sy: number): Point {
  return { x: sx / vp.zoom + vp.x, y: sy / vp.zoom + vp.y };
}

export function worldToScreen(vp: Viewport, wx: number, wy: number): Point {
  return { x: (wx - vp.x) * vp.zoom, y: (wy - vp.y) * vp.zoom };
}

export function zoomAtPoint(vp: Viewport, sx: number, sy: number, factor: number): Viewport {
  const zoom = clamp(vp.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const w = screenToWorld(vp, sx, sy);
  return { zoom, x: w.x - sx / zoom, y: w.y - sy / zoom };
}
