import type { BBox } from './bbox';
import type { HandlePosition } from '../../interactions/machine';

/**
 * 按 handle 的 n/s/e/w 分量调整组框对应边。
 * dx/dy 为指针相对拖拽起点（手柄初始位置）的总位移；
 * 拖到对侧时宽/高夹住最小尺寸 min。
 */
export function resizeGroup(orig: BBox, handle: HandlePosition, dx: number, dy: number, min = 10): BBox {
  let { x, y, width, height } = orig;
  if (handle.includes('e')) {
    width = Math.max(min, orig.width + dx);
  }
  if (handle.includes('w')) {
    width = Math.max(min, orig.width - dx);
    x = orig.x + orig.width - width;
  }
  if (handle.includes('s')) {
    height = Math.max(min, orig.height + dy);
  }
  if (handle.includes('n')) {
    height = Math.max(min, orig.height - dy);
    y = orig.y + orig.height - height;
  }
  return { x, y, width, height };
}

/** 把子框按组框 from→to 的仿射缩放映射（用于多选缩放） */
export function mapBBox(child: BBox, fromGroup: BBox, toGroup: BBox): BBox {
  const sx = fromGroup.width === 0 ? 1 : toGroup.width / fromGroup.width;
  const sy = fromGroup.height === 0 ? 1 : toGroup.height / fromGroup.height;
  return {
    x: toGroup.x + (child.x - fromGroup.x) * sx,
    y: toGroup.y + (child.y - fromGroup.y) * sy,
    width: child.width * sx,
    height: child.height * sy,
  };
}
