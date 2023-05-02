import { describe, it, expect } from 'vitest';
import { screenToWorld, worldToScreen, zoomAtPoint, fitViewport, MIN_ZOOM, MAX_ZOOM } from './viewport';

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

describe('fitViewport（适应屏幕）', () => {
  it('fitViewport 内容居中且不超过 zoom 1', () => {
    const vp = fitViewport({ x: 0, y: 0, width: 4000, height: 2000 }, 1000, 800, 40);
    expect(vp.zoom).toBeCloseTo(0.23, 2);
    // 内容中心 (2000,1000) 应在视口中心:screenCenter = (500,400)
    expect((2000 - vp.x) * vp.zoom).toBeCloseTo(500, 0);
    expect((1000 - vp.y) * vp.zoom).toBeCloseTo(400, 0);
  });

  it('默认 padding=40', () => {
    const vp = fitViewport({ x: 0, y: 0, width: 4000, height: 2000 }, 1000, 800);
    expect(vp.zoom).toBeCloseTo(0.23, 2);
  });

  it('小内容不放大：zoom 固定 1 并居中', () => {
    const vp = fitViewport({ x: 100, y: 50, width: 200, height: 100 }, 1000, 800, 40);
    expect(vp.zoom).toBe(1);
    // 内容中心 (200,100) → 视口中心 (500,400)
    expect((200 - vp.x) * vp.zoom).toBeCloseTo(500, 6);
    expect((100 - vp.y) * vp.zoom).toBeCloseTo(400, 6);
  });

  it('超大内容 zoom 不低于 MIN_ZOOM', () => {
    const vp = fitViewport({ x: 0, y: 0, width: 1e7, height: 1e7 }, 1000, 800, 40);
    expect(vp.zoom).toBe(MIN_ZOOM);
  });

  it('空内容（零尺寸 bbox）：zoom 1，居中于内容原点，坐标有限', () => {
    const vp = fitViewport({ x: 0, y: 0, width: 0, height: 0 }, 1000, 800, 40);
    expect(vp.zoom).toBe(1);
    expect(Number.isFinite(vp.x)).toBe(true);
    expect(Number.isFinite(vp.y)).toBe(true);
    expect((0 - vp.x) * vp.zoom).toBeCloseTo(500, 6);
    expect((0 - vp.y) * vp.zoom).toBeCloseTo(400, 6);
  });
});
