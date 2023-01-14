import { describe, it, expect } from 'vitest';
import { screenToWorld, worldToScreen, zoomAtPoint, MIN_ZOOM, MAX_ZOOM } from './viewport';

describe('viewport math', () => {
  it('screenToWorld/worldToScreen 互逆', () => {
    const vp = { x: 100, y: -50, zoom: 2 };
    const w = screenToWorld(vp, 300, 200);
    expect(w).toEqual({ x: 250, y: 50 });
    const s = worldToScreen(vp, w.x, w.y);
    expect(s.x).toBeCloseTo(300);
    expect(s.y).toBeCloseTo(200);
  });

  it('zoomAtPoint 保持光标下世界点不动', () => {
    const vp = { x: 0, y: 0, zoom: 1 };
    const before = screenToWorld(vp, 400, 300);
    const vp2 = zoomAtPoint(vp, 400, 300, 1.2);
    const after = screenToWorld(vp2, 400, 300);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(vp2.zoom).toBeCloseTo(1.2);
  });

  it('zoom 被夹在 [MIN_ZOOM, MAX_ZOOM]', () => {
    expect(zoomAtPoint({ x: 0, y: 0, zoom: MIN_ZOOM }, 0, 0, 0.01).zoom).toBe(MIN_ZOOM);
    expect(zoomAtPoint({ x: 0, y: 0, zoom: MAX_ZOOM }, 0, 0, 100).zoom).toBe(MAX_ZOOM);
  });
});
