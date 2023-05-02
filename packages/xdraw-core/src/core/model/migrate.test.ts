import { describe, it, expect } from 'vitest';
import { migrateDoc, DOC_VERSION } from './migrate';
import type { DiagramDoc } from './types';

// v1 文档快照（v0.1 形态：无 version/rotation/textStyles/waypoints 等）
const v1Doc = {
  pages: [{
    id: 'p1', name: 'Page 1',
    nodes: { n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 120, height: 80, fill: '#fff', stroke: '#1e1e1e', strokeWidth: 2, text: 'hi', fontSize: 14, groupId: null } },
    edges: { e1: { id: 'e1', source: { nodeId: 'n1', anchor: 'right' }, target: { nodeId: 'n1', anchor: 'left' }, stroke: '#1e1e1e', strokeWidth: 2, arrowEnd: true, label: '' } },
    nodeOrder: ['n1'], edgeOrder: ['e1'],
  }],
} as unknown as DiagramDoc;

describe('migrateDoc', () => {
  it('v1 → v2:补默认值', () => {
    const d = migrateDoc(v1Doc);
    expect(d.version).toBe(DOC_VERSION);
    expect(d.name).toBe('未命名文档');
    const n = d.pages[0].nodes.n1;
    expect(n.rotation).toBe(0);
    expect(n.textAlign).toBe('center');
    expect(n.textStyles).toEqual([]);
    const e = d.pages[0].edges.e1;
    expect(e.waypoints).toEqual([]);
    expect(e.lineStyle).toBe('orthogonal');
    expect(e.dash).toBe(false);
    expect(e.arrowStart).toBe(false);
  });
  it('幂等:v2 输入原样返回(引用相等字段值不变)', () => {
    const once = migrateDoc(v1Doc);
    const twice = migrateDoc(once);
    expect(twice).toEqual(once);
  });
});
