import { describe, it, expect } from 'vitest';
import { applyCropDrag, clampCrop, DEFAULT_CROP, MIN_CROP } from './crop';
import type { CropRect } from '../model/types';

describe('applyCropDrag', () => {
  it('e 手柄：右缘移动，左缘钉住', () => {
    const r = applyCropDrag(DEFAULT_CROP, 'e', -0.2, 0.3);
    expect(r).toEqual({ x: 0, y: 0, width: 0.8, height: 1 });
  });

  it('w 手柄：左缘移动，右缘钉住（x 与 width 同步收缩）', () => {
    const r = applyCropDrag(DEFAULT_CROP, 'w', 0.3, -0.5);
    expect(r).toEqual({ x: 0.3, y: 0, width: 0.7, height: 1 });
  });

  it('s/n 手柄：下缘/上缘移动', () => {
    expect(applyCropDrag(DEFAULT_CROP, 's', 0, -0.4)).toEqual({ x: 0, y: 0, width: 1, height: 0.6 });
    expect(applyCropDrag(DEFAULT_CROP, 'n', 0, 0.25)).toEqual({ x: 0, y: 0.25, width: 1, height: 0.75 });
  });

  it('se 角：两缘同时移动', () => {
    const r = applyCropDrag(DEFAULT_CROP, 'se', -0.1, -0.2);
    expect(r).toEqual({ x: 0, y: 0, width: 0.9, height: 0.8 });
  });

  it('nw 角：左缘与上缘移动，右缘与下缘钉住', () => {
    const r = applyCropDrag(DEFAULT_CROP, 'nw', 0.2, 0.1);
    expect(r).toEqual({ x: 0.2, y: 0.1, width: 0.8, height: 0.9 });
  });

  it('最小裁剪分数 MIN_CROP：拖过对缘时被夹住', () => {
    const r = applyCropDrag({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 }, 'e', -0.9, 0);
    expect(r.width).toBe(MIN_CROP);
    // 上缘拖过下缘
    const r2 = applyCropDrag({ x: 0, y: 0.5, width: 1, height: 0.5 }, 'n', 0, 0.9);
    expect(r2.height).toBeCloseTo(MIN_CROP);
    expect(r2.y).toBeCloseTo(1 - MIN_CROP);
  });

  it('clamp 在 [0,1]：向右拖出边界', () => {
    const r = applyCropDrag({ x: 0.8, y: 0, width: 0.2, height: 1 }, 'e', 0.5, 0);
    expect(r.width).toBeCloseTo(0.2);
    const r2 = applyCropDrag({ x: 0.1, y: 0, width: 0.5, height: 1 }, 'w', -0.5, 0);
    expect(r2.x).toBe(0);
    expect(r2.width).toBeCloseTo(0.6);
  });

  it('不修改入参（不可变）', () => {
    const crop: CropRect = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
    applyCropDrag(crop, 'se', 0.1, 0.1);
    expect(crop).toEqual({ x: 0.1, y: 0.1, width: 0.5, height: 0.5 });
  });
});

describe('clampCrop', () => {
  it('把非法 crop 拉回合法区间', () => {
    expect(clampCrop({ x: -0.2, y: 0.5, width: 2, height: 0.01 })).toEqual({
      x: 0, y: 0.5, width: 1, height: MIN_CROP,
    });
  });
});
