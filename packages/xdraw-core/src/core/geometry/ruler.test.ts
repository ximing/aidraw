import { describe, it, expect } from 'vitest';
import { computeRulerTicks, pickGridStep, pickRulerStep } from './ruler';

describe('pickRulerStep', () => {
  it('zoom=1 时步长为 100（[1,2,5]×10^n 中屏幕间距 ≥60px 的最小者）', () => {
    expect(pickRulerStep(1)).toBe(100);
  });

  it('zoom=0.5 时步长为 200', () => {
    expect(pickRulerStep(0.5)).toBe(200);
  });

  it('zoom=2 时步长为 50', () => {
    expect(pickRulerStep(2)).toBe(50);
  });

  it('zoom=8 时步长为 10', () => {
    expect(pickRulerStep(8)).toBe(10);
  });

  it('zoom=0.1 时步长为 1000', () => {
    expect(pickRulerStep(0.1)).toBe(1000);
  });
});

describe('pickGridStep', () => {
  it('zoom=1 时步长为 10（10×1=10px 已达最小屏幕间距）', () => {
    expect(pickGridStep(1)).toBe(10);
  });

  it('zoom≥1 恒为 10（下限档位即满足间距）', () => {
    expect(pickGridStep(2)).toBe(10);
    expect(pickGridStep(4)).toBe(10);
    expect(pickGridStep(8)).toBe(10);
  });

  it('zoom=0.5 时步长为 20（10×0.5=5px 过密，20×0.5=10px 达标）', () => {
    expect(pickGridStep(0.5)).toBe(20);
  });

  it('zoom=0.2 时步长为 50', () => {
    expect(pickGridStep(0.2)).toBe(50);
  });

  it('zoom=0.1 时步长为 100', () => {
    expect(pickGridStep(0.1)).toBe(100);
  });

  it('非法 zoom 兜底返回 10', () => {
    expect(pickGridStep(0)).toBe(10);
    expect(pickGridStep(-1)).toBe(10);
    expect(pickGridStep(NaN)).toBe(10);
    expect(pickGridStep(Infinity)).toBe(10);
  });

  it('步长恒为吸附格点（GRID_SIZE=10）的整数倍：网格点永远落在吸附格点上', () => {
    for (const zoom of [0.1, 0.13, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 5, 8]) {
      expect(pickGridStep(zoom) % 10).toBe(0);
    }
  });
});

describe('computeRulerTicks', () => {
  it('原点在屏幕 0 处：刻度为世界步长的整数倍', () => {
    const ticks = computeRulerTicks({ x: 0, y: 0, zoom: 1 }, 350, 'x');
    expect(ticks.map((t) => t.screen)).toEqual([0, 100, 200, 300]);
    expect(ticks.map((t) => t.label)).toEqual(['0', '100', '200', '300']);
  });

  it('major 每 5 格', () => {
    const ticks = computeRulerTicks({ x: 0, y: 0, zoom: 1 }, 550, 'x');
    expect(ticks.map((t) => t.major)).toEqual([true, false, false, false, false, true]);
  });

  it('视口偏移：刻度世界值 = 屏幕 0 换算回世界后向上取整到步长', () => {
    // 屏幕 0 对应世界 x=150，首个刻度在世界 200、屏幕 (200-150)*1=50
    const ticks = computeRulerTicks({ x: 150, y: 0, zoom: 1 }, 300, 'x');
    expect(ticks[0]).toEqual({ screen: 50, label: '200', major: false });
    expect(ticks.map((t) => t.screen)).toEqual([50, 150, 250]);
  });

  it('zoom=0.5 时步长 200，屏幕间距 100px', () => {
    const ticks = computeRulerTicks({ x: 0, y: 0, zoom: 0.5 }, 500, 'x');
    expect(ticks.map((t) => t.label)).toEqual(['0', '200', '400', '600', '800', '1000']);
    expect(ticks.map((t) => t.screen)).toEqual([0, 100, 200, 300, 400, 500]);
  });

  it('y 轴使用 vp.y', () => {
    const ticks = computeRulerTicks({ x: 0, y: -50, zoom: 1 }, 200, 'y');
    // 屏幕 0 对应世界 y=-50，首刻度世界 0、屏幕 50
    expect(ticks[0]).toEqual({ screen: 50, label: '0', major: true });
    expect(ticks.map((t) => t.screen)).toEqual([50, 150]);
  });

  it('负世界值取整方向正确', () => {
    const ticks = computeRulerTicks({ x: -250, y: 0, zoom: 1 }, 120, 'x');
    // 屏幕 0 对应世界 -250，刻度世界 -200/-100，屏幕 50/150(超出)
    expect(ticks.map((t) => t.label)).toEqual(['-200']);
    expect(ticks[0].screen).toBe(50);
  });

  it('lengthPx 之外不产生刻度', () => {
    const ticks = computeRulerTicks({ x: 0, y: 0, zoom: 1 }, 99, 'x');
    expect(ticks.map((t) => t.screen)).toEqual([0]);
  });
});
