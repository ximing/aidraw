// 图片裁剪几何：crop 为相对原图尺寸的 0-1 分数矩形；拖拽移动被拖缘、钉住对缘，
// clamp 到 [0,1] 且不小于 MIN_CROP。dFrac 为世界位移换算的分数位移（交互层计算后传入）。
import type { CropRect, HandlePosition } from '../model/types';

export const DEFAULT_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 };
/** 最小裁剪分数（宽高各自下限），防止拖过对缘得到零/负尺寸 */
export const MIN_CROP = 0.05;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function clampCrop(crop: CropRect): CropRect {
  const x = clamp01(crop.x);
  const y = clamp01(crop.y);
  return {
    x,
    y,
    width: Math.min(1 - x, Math.max(MIN_CROP, crop.width)),
    height: Math.min(1 - y, Math.max(MIN_CROP, crop.height)),
  };
}

/** 拖 handle 移动对应缘（角动两缘、边动一缘），对缘钉住；返回新 crop（不改入参） */
export function applyCropDrag(crop: CropRect, handle: HandlePosition, dFracX: number, dFracY: number): CropRect {
  let { x, y, width, height } = crop;
  if (handle.includes('w')) {
    // 左缘右移 = x 增大且 width 同步缩小（右缘钉住）；上限为右缘减 MIN_CROP
    const nx = Math.min(x + width - MIN_CROP, clamp01(x + dFracX));
    width += x - nx;
    x = nx;
  }
  if (handle.includes('e')) {
    width = Math.min(1 - x, Math.max(MIN_CROP, width + dFracX));
  }
  if (handle.includes('n')) {
    const ny = Math.min(y + height - MIN_CROP, clamp01(y + dFracY));
    height += y - ny;
    y = ny;
  }
  if (handle.includes('s')) {
    height = Math.min(1 - y, Math.max(MIN_CROP, height + dFracY));
  }
  return { x, y, width, height };
}
