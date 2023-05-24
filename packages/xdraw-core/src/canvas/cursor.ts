import type { ToolState } from '../interactions/machine';

/**
 * 画布光标：panning 中 grabbing；spaceDown 在 idle/stylePick 态显示 grab
 * （Space 抓手吞掉 stylePick，实际 pan，光标不撒谎；
 * 其余手势进行中 spaceDown 不改变行为）；格式刷无 Space 时 copy。
 */
export function canvasCursor(tool: ToolState, spaceDown: boolean): string | undefined {
  if (tool.name === 'panning') return 'grabbing';
  if (spaceDown && (tool.name === 'idle' || tool.name === 'stylePick')) return 'grab';
  if (tool.name === 'stylePick') return 'copy';
  // 连线工具/连线拖拽中：十字线（Space 优先——spaceDown 吞掉一切手势进抓手）
  if (!spaceDown && (tool.name === 'connector' || tool.name === 'connecting')) return 'crosshair';
  return undefined;
}
