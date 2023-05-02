import type { BBox } from '../core/geometry/bbox';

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

/** 零尺寸内容的兜底分母：避免除零产生 Infinity/NaN（空文档 → zoom 1 居中于原点） */
const MIN_CONTENT_SIZE = 1e-6;

/**
 * 适应屏幕：内容 bbox 留 padding 适配视口并居中。
 * zoom = clamp(min((vw-2p)/cw, (vh-2p)/ch, 1), MIN_ZOOM, MAX_ZOOM)——只缩小不放大（上限 1）。
 */
export function fitViewport(content: BBox, viewWidth: number, viewHeight: number, padding = 40): Viewport {
  const cw = Math.max(content.width, MIN_CONTENT_SIZE);
  const ch = Math.max(content.height, MIN_CONTENT_SIZE);
  const zoom = clamp(
    Math.min((viewWidth - 2 * padding) / cw, (viewHeight - 2 * padding) / ch, 1),
    MIN_ZOOM,
    MAX_ZOOM,
  );
  const cx = content.x + content.width / 2;
  const cy = content.y + content.height / 2;
  return { zoom, x: cx - viewWidth / (2 * zoom), y: cy - viewHeight / (2 * zoom) };
}
