import { describe, it, expect } from 'vitest';
import { createNode, createEdge, createDoc } from './factories';

describe('factories', () => {
  it('createNode 按类型给默认值，可注入 id', () => {
    const n = createNode('rect', 10, 20, 'n1');
    expect(n).toMatchObject({ id: 'n1', type: 'rect', x: 10, y: 20, width: 120, height: 80, groupId: null });
    expect(createNode('text', 0, 0).fill).toBe('none');
  });
  it('createNode v4 默认 hidden:false，name 缺席（可选字段不预置）', () => {
    const n = createNode('rect', 0, 0, 'n1');
    expect(n.hidden).toBe(false);
    expect('name' in n).toBe(false);
  });
  it('createDoc 含一个页面', () => {
    const doc = createDoc();
    expect(doc.pages).toHaveLength(1);
    expect(doc.pages[0].nodes).toEqual({});
  });
  it('createEdge 默认带箭头', () => {
    const e = createEdge({ nodeId: 'a', anchor: 'right' }, { nodeId: 'b', anchor: 'left' }, 'e1');
    expect(e).toMatchObject({ id: 'e1', arrowEnd: true, strokeWidth: 2 });
  });
});
