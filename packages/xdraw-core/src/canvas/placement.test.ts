import { describe, expect, it } from 'vitest';
import { ghostScreenBox, placedOrigin } from './placement';

describe('placedOrigin', () => {
  it('中心落在指针上，左上角按 10px 网格吸附', () => {
    expect(placedOrigin({ x: 103, y: 107 }, 120, 80, true)).toEqual({ x: 40, y: 70 });
  });

  it('吸附关闭时左上角就是中心减去半个尺寸', () => {
    expect(placedOrigin({ x: 103, y: 107 }, 120, 80, false)).toEqual({ x: 43, y: 67 });
  });
});

describe('ghostScreenBox', () => {
  const canvas = { left: 100, top: 50, width: 800, height: 600 };
  const viewport = { x: 0, y: 0, zoom: 1 };

  it('画布外：尺寸是默认宽高，中心跟指针', () => {
    expect(ghostScreenBox({ x: 10, y: 20 }, { width: 120, height: 80 }, viewport, true, null)).toEqual({
      left: -50,
      top: -20,
      width: 120,
      height: 80,
    });
  });

  it('画布内：位置与投放落点重合，缩放后屏幕尺寸跟着变', () => {
    // 指针相对画布 (103,107) → 世界 (103,107) → 吸附左上角 (40,70)
    const box = ghostScreenBox({ x: 203, y: 157 }, { width: 120, height: 80 }, viewport, true, canvas);
    expect(box).toEqual({ left: 140, top: 120, width: 120, height: 80 });
  });

  it('缩放 2：屏幕尺寸翻倍，落点按世界坐标换回屏幕', () => {
    const zoomed = { x: 0, y: 0, zoom: 2 };
    // 相对画布 (206,214) → 世界 (103,107) → 吸附 (40,70) → 屏幕 (80,140)
    const box = ghostScreenBox({ x: 306, y: 264 }, { width: 120, height: 80 }, zoomed, true, canvas);
    expect(box).toEqual({ left: 180, top: 190, width: 240, height: 160 });
  });
});
