import { describe, it, expect } from 'vitest';
import { registerShape, getShape, hasShape, listShapes } from './registry';
import { createNode } from '../model/factories';
import './basic';

describe('shape registry', () => {
  it('basic 四形状已注册', () => {
    for (const t of ['rect', 'ellipse', 'diamond', 'text']) expect(hasShape(t)).toBe(true);
  });
  it('getShape 未注册抛错', () => expect(() => getShape('nope')).toThrow());
  it('rect render 与 v0.1 几何一致(含 rx=4)', () => {
    const n = createNode('rect', 10, 20, 'n1');
    expect(getShape('rect').render(n)).toEqual({ kind: 'rect', x: 10, y: 20, width: 120, height: 80, rx: 4 });
  });
  it('diamond render 与 v0.1 点列一致', () => {
    const n = createNode('diamond', 0, 0, 'n1');
    expect(getShape('diamond').render(n)).toEqual({ kind: 'polygon', points: '60,0 120,40 60,80 0,40' });
  });
  it('createNode 从注册表取 defaults', () => {
    expect(createNode('text', 0, 0, 'n1').fill).toBe('none');
  });
  it('listShapes 按注册序返回；registerShape 可追加新形状', () => {
    expect(listShapes().map((d) => d.type)).toEqual([
      'rect', 'ellipse', 'diamond', 'text', 'image',
      // flow.ts 内置流程图形状（经 factories 副作用导入注册）
      'triangle', 'hexagon', 'pentagon', 'parallelogram', 'trapezoid', 'star',
      'arrow-right', 'arrow-left', 'plus', 'cross',
      'cylinder', 'cloud', 'note', 'callout', 'brace', 'document',
    ]);
    registerShape({
      type: 'stub',
      label: 'Stub',
      group: '基础',
      defaults: { width: 10, height: 10, fill: '#fff', stroke: '#000', strokeWidth: 1 },
      render: () => ({ kind: 'path', d: 'M0 0' }),
      icon: () => ({ kind: 'path', d: 'M0 0' }),
    });
    expect(hasShape('stub')).toBe(true);
  });
});
