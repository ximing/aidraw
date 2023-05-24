import { describe, it, expect } from 'vitest';
import { canvasCursor } from './cursor';
import type { ToolState } from '../interactions/machine';

describe('canvasCursor（光标不撒谎）', () => {
  it('idle 态 spaceDown → grab；panning → grabbing；stylePick → copy', () => {
    expect(canvasCursor({ name: 'idle' }, true)).toBe('grab');
    expect(canvasCursor({ name: 'idle' }, false)).toBeUndefined();
    expect(canvasCursor({ name: 'panning', startWorld: { x: 0, y: 0 }, startViewport: { x: 0, y: 0, zoom: 1 } }, false)).toBe('grabbing');
    expect(canvasCursor({ name: 'stylePick', style: {} }, false)).toBe('copy');
  });

  it('stylePick + spaceDown → grab（Space 抓手吞掉 stylePick，光标不撒谎）', () => {
    expect(canvasCursor({ name: 'stylePick', style: {} }, true)).toBe('grab');
    expect(canvasCursor({ name: 'stylePick', style: {} }, false)).toBe('copy');
  });

  it('moving 态 spaceDown 光标不变（不显示 grab）', () => {
    const moving: ToolState = { name: 'moving', startWorld: { x: 0, y: 0 }, originals: {} };
    expect(canvasCursor(moving, true)).toBeUndefined();
    expect(canvasCursor(moving, false)).toBeUndefined();
  });
});

describe('连线工具光标', () => {
  it('connector / connecting 为 crosshair；spaceDown 时不覆盖', () => {
    expect(canvasCursor({ name: 'connector' }, false)).toBe('crosshair');
    expect(
      canvasCursor(
        { name: 'connecting', sourceNodeId: 'n1', sourceAnchor: 'top', currentWorld: { x: 0, y: 0 } },
        false,
      ),
    ).toBe('crosshair');
    // Space 抓手吞掉连线手势：不显示 crosshair（光标不撒谎）
    expect(canvasCursor({ name: 'connector' }, true)).not.toBe('crosshair');
  });
});
