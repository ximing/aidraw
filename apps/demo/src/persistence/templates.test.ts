import { describe, it, expect } from 'vitest';
import { TEMPLATES } from './templates';
import { importJSON } from '@gmi/xdraw-core';
import { DOC_VERSION } from '@gmi/xdraw-core/core';

describe('TEMPLATES', () => {
  it('包含 blank/flowchart/swimlane 三模板', () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(['blank', 'flowchart', 'swimlane']);
    for (const t of TEMPLATES) expect(typeof t.name).toBe('string');
  });

  it('三模板产出合法当前版本文档(过 importJSON 往返)', () => {
    for (const t of TEMPLATES) {
      const doc = t.make();
      expect(() => importJSON(JSON.stringify(doc))).not.toThrow();
      expect(doc.version).toBe(DOC_VERSION);
      expect(doc.pages.length).toBeGreaterThan(0);
      // 往返后结构等价（校验器返回全新对象）
      expect(importJSON(JSON.stringify(doc))).toEqual(doc);
    }
  });

  it('flowchart 模板含 4 节点 3 边', () => {
    const d = TEMPLATES.find((t) => t.id === 'flowchart')!.make();
    expect(Object.keys(d.pages[0].nodes)).toHaveLength(4);
    expect(Object.keys(d.pages[0].edges)).toHaveLength(3);
    // 三条边均为正交带箭头，且端点引用存在的节点
    for (const e of Object.values(d.pages[0].edges)) {
      expect(e.arrowEnd).toBe(true);
      expect(e.lineStyle).toBe('orthogonal');
      expect(d.pages[0].nodes[e.source.nodeId]).toBeDefined();
      expect(d.pages[0].nodes[e.target.nodeId]).toBeDefined();
    }
  });

  it('swimlane 模板含 3 泳道 + 3 标题文本 + 2 任务矩形', () => {
    const d = TEMPLATES.find((t) => t.id === 'swimlane')!.make();
    const nodes = Object.values(d.pages[0].nodes);
    const lanes = nodes.filter((n) => n.type === 'rect' && n.fill === 'none');
    const tasks = nodes.filter((n) => n.type === 'rect' && n.fill !== 'none');
    const titles = nodes.filter((n) => n.type === 'text');
    expect(lanes).toHaveLength(3);
    expect(tasks).toHaveLength(2);
    expect(titles).toHaveLength(3);
    // 静态布局：无容器语义，全部 groupId 为 null
    for (const n of nodes) expect(n.groupId).toBeNull();
  });

  it('make() 每次返回全新对象（互不共享引用）', () => {
    for (const t of TEMPLATES) {
      const a = t.make();
      const b = t.make();
      expect(a).not.toBe(b);
      expect(a.pages[0]).not.toBe(b.pages[0]);
    }
  });
});
