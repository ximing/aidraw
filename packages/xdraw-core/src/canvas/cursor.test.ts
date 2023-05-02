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
