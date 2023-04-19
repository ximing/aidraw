import { describe, it, expect } from 'vitest';
import { NODE_STYLE_KEYS, EDGE_STYLE_KEYS, pickStyle, filterStyle, applyStyleSteps } from './style';
import { createNode, createEdge } from './factories';
import type { ShapeNode } from './types';

describe('样式键表', () => {
  it('节点四键 / 边六键', () => {
    expect(NODE_STYLE_KEYS).toEqual(['fill', 'stroke', 'strokeWidth', 'fontSize']);
    expect(EDGE_STYLE_KEYS).toEqual(['stroke', 'strokeWidth', 'dash', 'arrowStart', 'arrowEnd', 'lineStyle']);
  });
});

describe('pickStyle', () => {
  it('pickStyle 节点取四键', () => {
    const n = createNode('rect', 0, 0, 'n1'); // fill '#ffffff', stroke '#1e1e1e', strokeWidth 2, fontSize 14
    expect(pickStyle(n)).toEqual({ fill: '#ffffff', stroke: '#1e1e1e', strokeWidth: 2, fontSize: 14 });
  });

  it('pickStyle 边取六键', () => {
    const e = createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1');
    expect(pickStyle(e)).toEqual({
      stroke: '#1e1e1e',
      strokeWidth: 2,
      dash: false,
      arrowStart: false,
      arrowEnd: true,
      lineStyle: 'orthogonal',
    });
  });

  it('缺字段实体 pick 不含 undefined 键', () => {
    // 旧数据可能缺 fontSize 等样式字段：pick 结果不得携带 undefined（防刷入目标节点）
    const partial: Partial<ShapeNode> = { ...createNode('rect', 0, 0, 'n1') };
    delete partial.fontSize;
    const s = pickStyle(partial as ShapeNode) as Record<string, unknown>;
    expect('fontSize' in s).toBe(false);
    expect(s).toEqual({ fill: '#ffffff', stroke: '#1e1e1e', strokeWidth: 2 });
  });

  it('pickStyle 不复制 id/位置/文本/标签', () => {
    const n = { ...createNode('rect', 10, 20, 'n1'), text: 'hello' };
    const s = pickStyle(n) as Record<string, unknown>;
    for (const k of ['id', 'x', 'y', 'width', 'height', 'text', 'textStyles', 'rotation', 'groupId']) {
      expect(s).not.toHaveProperty(k);
    }
    const e = { ...createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1'), label: 'lbl' };
    const se = pickStyle(e) as Record<string, unknown>;
    for (const k of ['id', 'source', 'target', 'label', 'waypoints']) {
      expect(se).not.toHaveProperty(k);
    }
  });
});

describe('filterStyle', () => {
  it('仅保留指定键的子集', () => {
    expect(filterStyle({ fill: '#fff', dash: true, foo: 1 }, NODE_STYLE_KEYS)).toEqual({ fill: '#fff' });
    expect(filterStyle({ fill: '#fff', dash: true, stroke: '#000' }, EDGE_STYLE_KEYS)).toEqual({
      dash: true,
      stroke: '#000',
    });
  });

  it('style 中缺失的键不出现在结果里', () => {
    expect(filterStyle({ dash: true }, EDGE_STYLE_KEYS)).toEqual({ dash: true });
  });
});

describe('applyStyleSteps', () => {
  it('applyStyleSteps 对每 id 生成 updateNode', () => {
    const steps = applyStyleSteps('p1', ['a', 'b'], { fill: '#f00' });
    expect(steps).toEqual([
      { kind: 'updateNode', pageId: 'p1', id: 'a', attrs: { fill: '#f00' } },
      { kind: 'updateNode', pageId: 'p1', id: 'b', attrs: { fill: '#f00' } },
    ]);
  });

  it('applyStyleSteps 过滤非节点样式键（跨类安全：边样式刷节点只留交集）', () => {
    const steps = applyStyleSteps('p1', ['a'], { dash: true, arrowEnd: false, stroke: '#0f0', lineStyle: 'straight' });
    expect(steps).toEqual([{ kind: 'updateNode', pageId: 'p1', id: 'a', attrs: { stroke: '#0f0' } }]);
  });
});
