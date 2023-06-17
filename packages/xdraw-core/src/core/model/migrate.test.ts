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
  it('v1 → v4:补默认值（含 v3 locked/lineHeight/listType 与 v4 hidden）', () => {
    const d = migrateDoc(v1Doc);
    expect(d.version).toBe(DOC_VERSION);
    expect(d.version).toBe(4);
    expect(d.name).toBe('未命名文档');
    const n = d.pages[0].nodes.n1;
    expect(n.rotation).toBe(0);
    expect(n.textAlign).toBe('center');
    expect(n.textStyles).toEqual([]);
    expect(n.locked).toBe(false);
    expect(n.lineHeight).toBe(1.2);
    expect(n.listType).toBe('none');
    expect(n.hidden).toBe(false);
    expect(n.name).toBeUndefined(); // name 可选缺席，不补默认
    const e = d.pages[0].edges.e1;
    expect(e.waypoints).toEqual([]);
    expect(e.lineStyle).toBe('orthogonal');
    expect(e.dash).toBe(false);
    expect(e.arrowStart).toBe(false);
  });
  it('v2 文档（有 rotation 等，无 v3/v4 字段）→ v4:新字段补默认、旧值保留', () => {
    const v2Doc = {
      version: 2, name: 'd',
      pages: [{
        id: 'p1', name: 'Page 1',
        nodes: { n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 120, height: 80, fill: '#fff', stroke: '#1e1e1e', strokeWidth: 2, text: 'hi', fontSize: 14, groupId: null, rotation: 45, textAlign: 'left', textStyles: [] } },
        edges: {}, nodeOrder: ['n1'], edgeOrder: [],
      }],
    } as unknown as DiagramDoc;
    const d = migrateDoc(v2Doc);
    expect(d.version).toBe(4);
    const n = d.pages[0].nodes.n1;
    expect(n.rotation).toBe(45);
    expect(n.textAlign).toBe('left');
    expect(n.locked).toBe(false);
    expect(n.lineHeight).toBe(1.2);
    expect(n.listType).toBe('none');
    expect(n.hidden).toBe(false);
  });
  it('v3 文档（有 v3 字段，无 hidden）→ v4:hidden 补 false，v3 字段保留', () => {
    const v3Doc = {
      version: 3, name: 'd',
      pages: [{
        id: 'p1', name: 'Page 1',
        nodes: { n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 120, height: 80, fill: '#fff', stroke: '#1e1e1e', strokeWidth: 2, text: 'hi', fontSize: 14, groupId: null, rotation: 0, textAlign: 'center', textStyles: [], locked: true, lineHeight: 2, listType: 'bullet' } },
        edges: {}, nodeOrder: ['n1'], edgeOrder: [],
      }],
    } as unknown as DiagramDoc;
    const d = migrateDoc(v3Doc);
    expect(d.version).toBe(4);
    const n = d.pages[0].nodes.n1;
    expect(n.hidden).toBe(false);
    expect(n.locked).toBe(true);
    expect(n.lineHeight).toBe(2);
    expect(n.listType).toBe('bullet');
  });
  it('已有 hidden/name 的节点迁移时值保留（默认值在前被展开覆盖）', () => {
    const doc = {
      version: 3, name: 'd',
      pages: [{
        id: 'p1', name: 'Page 1',
        nodes: { n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 10, height: 10, fill: '#fff', stroke: '#000', strokeWidth: 1, text: '', fontSize: 14, groupId: null, rotation: 0, textAlign: 'center', textStyles: [], locked: false, lineHeight: 1.2, listType: 'none', hidden: true, name: '底稿' } },
        edges: {}, nodeOrder: ['n1'], edgeOrder: [],
      }],
    } as unknown as DiagramDoc;
    const n = migrateDoc(doc).pages[0].nodes.n1;
    expect(n.hidden).toBe(true);
    expect(n.name).toBe('底稿');
  });
  it('幂等:v4 输入原样返回(引用相等)', () => {
    const once = migrateDoc(v1Doc);
    const twice = migrateDoc(once);
    expect(twice).toBe(once);
  });
});
