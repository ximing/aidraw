import { describe, it, expect } from 'vitest';
import { alignNodes, distributeNodes } from './align';
import { createNode } from '../model/factories';
import type { ShapeNode } from '../model/types';

function node(id: string, x: number, y: number, width = 100, height = 50): ShapeNode {
  return { ...createNode('rect', x, y, id), width, height };
}

describe('alignNodes', () => {
  const a = node('a', 10, 0);
  const b = node('b', 50, 100, 200, 100);
  const c = node('c', 300, 40);

  it('left：所有节点对齐到最小 x', () => {
    const r = alignNodes([a, b, c], 'left');
    expect(r).toEqual([
      { id: 'b', attrs: { x: 10 } },
      { id: 'c', attrs: { x: 10 } },
    ]);
  });

  it('right：所有节点右缘对齐到最大 right', () => {
    // 最大 right = c.x + c.width = 400
    const r = alignNodes([a, b, c], 'right');
    expect(r).toEqual([
      { id: 'a', attrs: { x: 300 } },
      { id: 'b', attrs: { x: 200 } },
    ]);
  });

  it('centerX：所有节点中心对齐到整体包围盒中心', () => {
    // 整体包围盒 x:[10, 400]，中心 = 205
    const r = alignNodes([a, b, c], 'centerX');
    expect(r).toEqual([
      { id: 'a', attrs: { x: 155 } },
      { id: 'b', attrs: { x: 105 } },
      { id: 'c', attrs: { x: 155 } },
    ]);
  });

  it('top：所有节点对齐到最小 y', () => {
    const r = alignNodes([a, b, c], 'top');
    expect(r).toEqual([
      { id: 'b', attrs: { y: 0 } },
      { id: 'c', attrs: { y: 0 } },
    ]);
  });

  it('centerY：所有节点中心对齐到整体包围盒垂直中心', () => {
    // 整体包围盒 y:[0, 200]，中心 = 100
    const r = alignNodes([a, b, c], 'centerY');
    expect(r).toEqual([
      { id: 'a', attrs: { y: 75 } },
      { id: 'b', attrs: { y: 50 } },
      { id: 'c', attrs: { y: 75 } },
    ]);
  });

  it('bottom：所有节点底缘对齐到最大 bottom', () => {
    // 最大 bottom = b.y + b.height = 200
    const r = alignNodes([a, b, c], 'bottom');
    expect(r).toEqual([
      { id: 'a', attrs: { y: 150 } },
      { id: 'c', attrs: { y: 150 } },
    ]);
  });

  it('少于 2 个节点返回空数组', () => {
    expect(alignNodes([], 'left')).toEqual([]);
    expect(alignNodes([a], 'left')).toEqual([]);
  });

  it('已对齐的节点不产生更新项', () => {
    expect(alignNodes([node('a', 0, 0), node('b', 0, 50)], 'left')).toEqual([]);
  });
});

describe('distributeNodes', () => {
  it('h：固定两端，中间等距分布', () => {
    const a = node('a', 0, 0);
    const b = node('b', 200, 0);
    const c = node('c', 500, 0);
    // 总跨度 = 600，总宽 = 300，间隙 = 150 → b.x = 0 + 100 + 150 = 250
    expect(distributeNodes([a, b, c], 'h')).toEqual([{ id: 'b', attrs: { x: 250 } }]);
  });

  it('h：按中心排序后再分布（输入顺序无关）', () => {
    const a = node('a', 0, 0);
    const b = node('b', 200, 0);
    const c = node('c', 500, 0);
    expect(distributeNodes([c, a, b], 'h')).toEqual([{ id: 'b', attrs: { x: 250 } }]);
  });

  it('v：固定两端，中间等距分布', () => {
    const a = node('a', 0, 0, 100, 100);
    const b = node('b', 0, 300, 100, 100);
    const c = node('c', 0, 700, 100, 100);
    // 总跨度 = 800，总高 = 300，间隙 = 250 → b.y = 0 + 100 + 250 = 350
    expect(distributeNodes([a, b, c], 'v')).toEqual([{ id: 'b', attrs: { y: 350 } }]);
  });

  it('v：不同高度节点按间隙均分', () => {
    const a = node('a', 0, 0, 100, 50);
    const b = node('b', 0, 100, 100, 100);
    const c = node('c', 0, 400, 100, 50);
    // 总跨度 = 450，总高 = 200，间隙 = 125 → b.y = 50 + 125 = 175
    expect(distributeNodes([a, b, c], 'v')).toEqual([{ id: 'b', attrs: { y: 175 } }]);
  });

  it('少于 3 个节点返回空数组', () => {
    expect(distributeNodes([], 'h')).toEqual([]);
    expect(distributeNodes([node('a', 0, 0)], 'h')).toEqual([]);
    expect(distributeNodes([node('a', 0, 0), node('b', 100, 0)], 'h')).toEqual([]);
  });

  it('已等距分布时不产生更新项', () => {
    const a = node('a', 0, 0);
    const b = node('b', 150, 0);
    const c = node('c', 300, 0);
    expect(distributeNodes([a, b, c], 'h')).toEqual([]);
  });
});
