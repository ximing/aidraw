import type { ToolState } from '../interactions/machine';

/**
 * 画布光标：panning 中 grabbing；spaceDown 仅在 idle 态显示 grab
 * （手势进行中 spaceDown 不改变行为，光标不撒谎）；格式刷 copy。
 */
export function canvasCursor(tool: ToolState, spaceDown: boolean): string | undefined {
  if (tool.name === 'panning') return 'grabbing';
  if (tool.name === 'idle' && spaceDown) return 'grab';
  if (tool.name === 'stylePick') return 'copy';
  return undefined;
}
