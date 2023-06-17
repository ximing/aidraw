import { describe, it, expect } from 'vitest';
import { exportJSON, importJSON, pageExportBBox, renderPageSVG, renderSpec } from './export';
import { createDoc, createEdge, createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import { getShape } from '../core/shapes/registry';
import type { DiagramDoc, Page } from '../core/model/types';

function samplePage(): Page {
  const page = createPage('P1', 'p1');
  const a = createNode('rect', 10, 20, 'a');
  a.text = 'Hello <&>"';
  const b = createNode('ellipse', 200, 100, 'b');
  const c = createNode('diamond', 400, 40, 'c');
  const t = createNode('text', 300, 300, 't');
  t.text = 'line1\nline2';
  page.nodes = { a, b, c, t };
  page.nodeOrder = ['a', 'b', 'c', 't'];
  const e = createEdge({ nodeId: 'a', anchor: 'right' }, { nodeId: 'b', anchor: 'left' }, 'e1');
  page.edges = { e1: e };
  page.edgeOrder = ['e1'];
  return page;
}

function sampleDoc(): DiagramDoc {
  return { version: DOC_VERSION, name: '示例', pages: [samplePage()] };
}

describe('exportJSON / importJSON', () => {
  it('round-trip 深相等', () => {
    const doc = sampleDoc();
    expect(importJSON(exportJSON(doc))).toEqual(doc);
  });

  it('exportJSON 输出可被 JSON.parse 还原', () => {
    const doc = sampleDoc();
    expect(JSON.parse(exportJSON(doc))).toEqual(doc);
  });

  it('空文档（默认工厂）也能 round-trip', () => {
    const doc = createDoc();
    expect(importJSON(exportJSON(doc))).toEqual(doc);
  });

  it('拒绝非法 JSON 文本', () => {
    expect(() => importJSON('not json {')).toThrow();
  });

  it('拒绝缺 pages 的结构', () => {
    expect(() => importJSON('{}')).toThrow(/pages/);
  });

  it('拒绝空 pages 数组', () => {
    expect(() => importJSON('{"pages":[]}')).toThrow(/pages/);
  });

  it('拒绝缺 nodes 的 page', () => {
    expect(() => importJSON('{"pages":[{"id":"p","name":"x"}]}')).toThrow();
  });

  it('拒绝非字符串的节点 type', () => {
    const doc = sampleDoc() as unknown as { pages: { nodes: Record<string, { type: unknown }> }[] };
    doc.pages[0].nodes['a'].type = 42;
    expect(() => importJSON(JSON.stringify(doc))).toThrow(/type/);
  });

  it('拒绝空字符串的节点 type', () => {
    const doc = sampleDoc();
    doc.pages[0].nodes['a'].type = '' as never;
    expect(() => importJSON(JSON.stringify(doc))).toThrow(/type/);
  });

  it('v1 JSON 导入自动迁移到 v4', () => {
    const v1 = JSON.stringify({ pages: [{ id: 'p1', name: 'P1', nodes: { n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 10, height: 10, fill: '#fff', stroke: '#000', strokeWidth: 1, text: '', fontSize: 14, groupId: null } }, edges: {}, nodeOrder: ['n1'], edgeOrder: [] }] });
    const doc = importJSON(v1);
    expect(doc.version).toBe(4);
    expect(doc.pages[0].nodes.n1.rotation).toBe(0);
    expect(doc.pages[0].nodes.n1.locked).toBe(false);
    expect(doc.pages[0].nodes.n1.lineHeight).toBe(1.2);
    expect(doc.pages[0].nodes.n1.listType).toBe('none');
    expect(doc.pages[0].nodes.n1.hidden).toBe(false);
  });

  it('v2 JSON（无 v3 字段）导入可加载，新字段补默认', () => {
    const v2 = JSON.stringify({ version: 2, name: 'd', pages: [{ id: 'p1', name: 'P1', nodes: { n1: { id: 'n1', type: 'rect', x: 0, y: 0, width: 10, height: 10, fill: '#fff', stroke: '#000', strokeWidth: 1, text: '', fontSize: 14, groupId: null, rotation: 0, textAlign: 'center', textStyles: [] } }, edges: {}, nodeOrder: ['n1'], edgeOrder: [] }] });
    const doc = importJSON(v2);
    expect(doc.version).toBe(4);
    expect(doc.pages[0].nodes.n1.locked).toBe(false);
    expect(doc.pages[0].nodes.n1.hidden).toBe(false);
  });

  it('v4 字段 round-trip：hidden/name 导出再导入不丢（锁死伪报版本丢字段路径）', () => {
    const doc = sampleDoc();
    const a = doc.pages[0].nodes['a'];
    a.hidden = true;
    a.name = '底稿矩形';
    const restored = importJSON(exportJSON(doc));
    expect(restored).toEqual(doc); // 全文档深相等：hidden/name 均在
    const ra = restored.pages[0].nodes['a'];
    expect(ra.hidden).toBe(true);
    expect(ra.name).toBe('底稿矩形');
  });

  it('name 缺席时保持缺席（不预置空串/undefined 键）', () => {
    const doc = sampleDoc();
    const restored = importJSON(exportJSON(doc));
    expect('name' in restored.pages[0].nodes['a']).toBe(false);
  });

  it('parseNode 防御：hidden 非布尔拒绝；name 非字符串降级为缺席', () => {
    const bad = sampleDoc();
    (bad.pages[0].nodes['a'] as { hidden: unknown }).hidden = 'yes';
    expect(() => importJSON(JSON.stringify(bad))).toThrow(/hidden/);

    const weird = sampleDoc();
    (weird.pages[0].nodes['a'] as { name: unknown }).name = 42;
    const restored = importJSON(JSON.stringify(weird));
    expect(restored.pages[0].nodes['a'].name).toBeUndefined();
  });

  it('v3 字段 round-trip：locked/lineHeight/listType/image.crop', () => {
    const doc = sampleDoc();
    const a = doc.pages[0].nodes['a'];
    a.locked = true;
    a.lineHeight = 2;
    a.listType = 'bullet';
    a.image = { dataUrl: 'data:image/png;base64,AAA', naturalWidth: 100, naturalHeight: 50, crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.5 } };
    const restored = importJSON(exportJSON(doc));
    const ra = restored.pages[0].nodes['a'];
    expect(ra.locked).toBe(true);
    expect(ra.lineHeight).toBe(2);
    expect(ra.listType).toBe('bullet');
    expect(ra.image?.crop).toEqual({ x: 0.1, y: 0.2, width: 0.5, height: 0.5 });
  });

  it('拒绝非法 listType 与非法 crop（缺字段/超界/零宽）', () => {
    const doc = sampleDoc();
    (doc.pages[0].nodes['a'] as { listType: unknown }).listType = 'roman';
    expect(() => importJSON(JSON.stringify(doc))).toThrow(/listType/);

    const bad = (crop: unknown) => {
      const d = sampleDoc();
      d.pages[0].nodes['a'].image = { dataUrl: 'data:image/png;base64,AAA', naturalWidth: 10, naturalHeight: 10, crop: crop as never };
      expect(() => importJSON(JSON.stringify(d))).toThrow(/crop/);
    };
    bad({ x: 0, y: 0, width: 1 }); // 缺 height
    bad({ x: -0.1, y: 0, width: 1, height: 1 }); // 超界
    bad({ x: 0, y: 0, width: 0, height: 1 }); // 零宽
  });

  it('未知 shape type 不再拒绝(注册表接管渲染)', () => {
    const j = JSON.stringify({ version: 2, name: 'd', pages: [{ id: 'p1', name: 'P1', nodes: { n1: { id: 'n1', type: 'future-shape', x: 0, y: 0, width: 10, height: 10, fill: '#fff', stroke: '#000', strokeWidth: 1, text: '', fontSize: 14, groupId: null, rotation: 0, textAlign: 'center', textStyles: [] } }, edges: {}, nodeOrder: ['n1'], edgeOrder: [] }] });
    expect(() => importJSON(j)).not.toThrow();
  });

  it('拒绝字段类型错误（text 非字符串）', () => {
    const doc = sampleDoc() as unknown as { pages: { nodes: Record<string, { text: unknown }> }[] };
    doc.pages[0].nodes['a'].text = 42;
    expect(() => importJSON(JSON.stringify(doc))).toThrow();
  });

  it('拒绝引用缺失节点的边', () => {
    const doc = sampleDoc();
    doc.pages[0].edges['e1'].source.nodeId = 'ghost';
    expect(() => importJSON(JSON.stringify(doc))).toThrow();
  });

  it('nodeOrder 去悬空引用并补齐缺失节点', () => {
    const doc = sampleDoc();
    doc.pages[0].nodeOrder = ['a', 'ghost'];
    const restored = importJSON(JSON.stringify(doc));
    expect(restored.pages[0].nodeOrder.sort()).toEqual(['a', 'b', 'c', 't']);
  });

  it('endpoint 带 fx/fy（[0,1]）可 round-trip', () => {
    const doc = sampleDoc();
    doc.pages[0].edges['e1'].target = { nodeId: 'b', anchor: 'left', fx: 0, fy: 0.25 };
    const restored = importJSON(JSON.stringify(doc));
    expect(restored.pages[0].edges['e1'].target).toEqual({ nodeId: 'b', anchor: 'left', fx: 0, fy: 0.25 });
  });

  it('endpoint 无 fx/fy 的旧文档行为不变（字段缺省）', () => {
    const doc = sampleDoc();
    const restored = importJSON(JSON.stringify(doc));
    expect(restored.pages[0].edges['e1'].target).toEqual({ nodeId: 'b', anchor: 'left' });
  });

  it('拒绝越界/非有限的 fx', () => {
    const doc = sampleDoc();
    doc.pages[0].edges['e1'].source = { nodeId: 'a', anchor: 'right', fx: 1.5 };
    expect(() => importJSON(JSON.stringify(doc))).toThrow(/fx/);
    const doc2 = sampleDoc();
    doc2.pages[0].edges['e1'].source = { nodeId: 'a', anchor: 'right', fy: Number.NaN };
    expect(() => importJSON(JSON.stringify(doc2))).toThrow(/fy/);
  });
});

describe('renderPageSVG', () => {
  it('以 <svg 开头且含背景/图形/路径/箭头 marker', () => {
    const svg = renderPageSVG(samplePage());
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('<rect'); // 背景 + rect 节点
    expect(svg).toContain('<ellipse');
    expect(svg).toContain('<polygon'); // diamond
    expect(svg).toContain('<path'); // 边
    expect(svg).toContain('marker-end="url(#arrow)"');
  });

  it('文本被 XML 转义且多行拆 tspan', () => {
    const svg = renderPageSVG(samplePage());
    expect(svg).toContain('Hello &lt;&amp;&gt;&quot;');
    expect(svg).not.toContain('Hello <&>');
    expect(svg).toContain('<tspan');
    expect(svg).toContain('line2');
  });

  it('viewBox 包住全部内容（含 padding）', () => {
    const svg = renderPageSVG(samplePage());
    const m = svg.match(/viewBox="(-?\d+) (-?\d+) (\d+) (\d+)"/);
    expect(m).not.toBeNull();
    const [, vx, vy, vw, vh] = m!.map(Number);
    // 内容范围 x:10..520, y:20..332（text 节点 300,300 120x32），padding 40
    expect(vx).toBeLessThanOrEqual(10);
    expect(vy).toBeLessThanOrEqual(20);
    expect(vx + vw).toBeGreaterThanOrEqual(520);
    expect(vy + vh).toBeGreaterThanOrEqual(332);
  });

  it('空页面输出合法空画布 svg', () => {
    const svg = renderPageSVG(createPage('Empty', 'p'));
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('</svg>');
  });

  it('边 dash/arrowStart/label 与画布渲染同步导出', () => {
    const page = samplePage();
    const e = page.edges['e1'];
    e.dash = true;
    e.arrowStart = true;
    e.label = '关联<&';
    const svg = renderPageSVG(page);
    expect(svg).toContain('stroke-dasharray="8 4"');
    expect(svg).toContain('marker-start="url(#arrow)"');
    expect(svg).toContain('marker-end="url(#arrow)"'); // arrowEnd 默认 true
    expect(svg).toContain('关联&lt;&amp;');
    expect(svg).toContain('paint-order="stroke"');
  });

  it('边默认无虚线/无起点箭头/无标签', () => {
    const svg = renderPageSVG(samplePage());
    expect(svg).not.toContain('stroke-dasharray');
    expect(svg).not.toContain('marker-start');
  });

  it('未注册 shape type 的节点导出跳过形状不抛错，文本仍输出', () => {
    const page = samplePage();
    page.nodes['a'] = { ...page.nodes['a'], type: 'ghost-shape' };
    const svg = renderPageSVG(page);
    expect(svg).toContain('Hello &lt;&amp;&gt;&quot;');
    // 其余已注册形状不受影响
    expect(svg).toContain('<ellipse');
  });
});

describe('富文本分段导出', () => {
  const pageWith = (n: ReturnType<typeof createNode>): Page => ({
    ...createPage('P1', 'p1'),
    nodes: { [n.id]: n },
    nodeOrder: [n.id],
  });
  it('富文本导出:分段 tspan 带 font-weight/font-size', () => {
    const n = { ...createNode('rect', 0, 0, 'n1'), text: 'Hello World', textStyles: [{ start: 6, end: 11, bold: true, fontSize: 20 }] };
    const svg = renderPageSVG(pageWith(n));
    expect(svg).toContain('font-weight="bold"');
    expect(svg).toContain('font-size="20"');
  });
  it('italic/color 段导出 font-style/fill', () => {
    const n = { ...createNode('rect', 0, 0, 'n1'), text: 'abc', textStyles: [{ start: 0, end: 3, italic: true, color: '#ff0000' }] };
    const svg = renderPageSVG(pageWith(n));
    expect(svg).toContain('font-style="italic"');
    expect(svg).toContain('fill="#ff0000"');
  });
  it('空 textStyles 输出与 v0.1 逐字一致(回归)', () => {
    const n = { ...createNode('rect', 0, 0, 'n1'), text: 'line1\nline2' };
    const svg = renderPageSVG(pageWith(n));
    expect(svg).toContain(
      '<text x="60" y="40" text-anchor="middle" dominant-baseline="central" font-size="14" font-family="sans-serif" fill="#1e1e1e">' +
      '<tspan x="60" dy="0">line1</tspan><tspan x="60" dy="16.8">line2</tspan></text>',
    );
  });
  it('多行 × 跨行样式:行首 tspan 带 x/dy,行内续段不带', () => {
    const n = { ...createNode('rect', 0, 0, 'n1'), text: 'ab\ncd', textStyles: [{ start: 1, end: 4, bold: true }] };
    const svg = renderPageSVG(pageWith(n));
    expect(svg).toContain(
      '<tspan x="60" dy="0">a</tspan><tspan font-weight="bold">b</tspan>' +
      '<tspan x="60" dy="16.8" font-weight="bold">c</tspan><tspan>d</tspan>',
    );
  });
  it('textAlign left/right:锚点 start/end,x 偏移 ±6', () => {
    const left = renderPageSVG(pageWith({ ...createNode('rect', 10, 20, 'n1'), text: 'hi', textAlign: 'left' as const }));
    expect(left).toContain('text-anchor="start"');
    expect(left).toContain('<tspan x="16" dy="0">hi</tspan>');
    const right = renderPageSVG(pageWith({ ...createNode('rect', 10, 20, 'n1'), text: 'hi', textAlign: 'right' as const }));
    expect(right).toContain('text-anchor="end"');
    expect(right).toContain('<tspan x="124" dy="0">hi</tspan>');
  });
  it('分段文本内容 XML 转义', () => {
    const n = { ...createNode('rect', 0, 0, 'n1'), text: '<b>', textStyles: [{ start: 0, end: 3, bold: true }] };
    const svg = renderPageSVG(pageWith(n));
    expect(svg).toContain('<tspan x="60" dy="0" font-weight="bold">&lt;b&gt;</tspan>');
    expect(svg).not.toContain('<tspan x="60" dy="0" font-weight="bold"><b></tspan>');
  });
});

describe('image 节点', () => {
  const withImage = (page: Page, dataUrl = 'data:image/png;base64,AAA') => {
    const n = createNode('image', 5, 6, 'img1');
    n.image = { dataUrl, naturalWidth: 10, naturalHeight: 20 };
    page.nodes['img1'] = n;
    page.nodeOrder.push('img1');
    return n;
  };

  it('含 image 的节点 importJSON 往返保留 image 字段', () => {
    const doc = sampleDoc();
    withImage(doc.pages[0]);
    expect(importJSON(exportJSON(doc))).toEqual(doc);
  });

  it('拒绝非 data:image/ 前缀的 dataUrl', () => {
    const doc = sampleDoc();
    withImage(doc.pages[0], 'https://evil.example/x.png');
    expect(() => importJSON(JSON.stringify(doc))).toThrow(/data:image\//);
  });

  it('renderPageSVG 为图片节点输出 <image href>', () => {
    const page = samplePage();
    withImage(page);
    const svg = renderPageSVG(page);
    expect(svg).toContain('<image');
    expect(svg).toContain('href="data:image/png;base64,AAA"');
    expect(svg).toContain('preserveAspectRatio="none"');
  });
});

describe('hidden 节点导出排除（v4）', () => {
  it('renderPageSVG 不输出 hidden 节点；任一端 hidden 的边连带排除', () => {
    const page = samplePage();
    page.nodes['a'].hidden = true; // e1(a→b) 因 a hidden 连带不导出
    const svg = renderPageSVG(page);
    expect(svg).not.toContain('Hello &lt;&amp;&gt;&quot;'); // a 的文本消失
    expect(svg).toContain('<ellipse'); // b 仍在
    expect(svg).not.toContain('marker-end="url(#arrow)"'); // 唯一边 e1 被排除
    // 对照：无 hidden 时边导出带箭头 marker
    expect(renderPageSVG(samplePage())).toContain('marker-end="url(#arrow)"');
  });

  it('pageExportBBox 不计 hidden 节点（远端 hidden 不撑大导出区域）', () => {
    const page = samplePage();
    const before = pageExportBBox(page);
    const baseline = pageExportBBox(samplePage());
    // 无 hidden 时两者一致（对照组）
    expect(before).toEqual(baseline);

    const p2 = samplePage();
    // 把最右侧的 diamond(c, x=400) 设为 hidden：导出右边界应收窄到 text(t, x=300, w=120)
    p2.nodes['c'].hidden = true;
    const bb = pageExportBBox(p2);
    expect(bb.x + bb.width).toBeLessThanOrEqual(300 + 120 + 40 + 1); // 右缘 ≤ t 右缘 + PAD（容差 1）
  });

  it('全部节点 hidden 时回退空页 800x600（同空页行为）', () => {
    const page = samplePage();
    for (const n of Object.values(page.nodes)) n.hidden = true;
    expect(pageExportBBox(page)).toEqual({ x: -40, y: -40, width: 880, height: 680 });
    const svg = renderPageSVG(page);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toContain('<ellipse');
  });
});

describe('renderSpec', () => {
  it('path 分支输出 <path d="...">，d 被 XML 转义，extra 属性原样拼接', () => {
    const s = renderSpec(
      { kind: 'path', d: 'M0,0 L10,10 "q"<' },
      { fill: '#fff', stroke: '#000', 'stroke-width': 2 },
    );
    expect(s).toBe('<path d="M0,0 L10,10 &quot;q&quot;&lt;" fill="#fff" stroke="#000" stroke-width="2"/>');
  });

  it('flow path 形状（cylinder）可经 renderSpec 导出为 <path>', () => {
    const n = createNode('cylinder', 10, 20, 'c1');
    const s = renderSpec(getShape(n.type).render(n), { fill: n.fill });
    expect(s.startsWith('<path d="M 10,32 ')).toBe(true);
    expect(s).toContain(' fill="#ffffff"');
  });

  it('image 分支输出 <image> 元素，extra 属性（href 等）原样拼接（台账遗留补测）', () => {
    const s = renderSpec(
      { kind: 'image', x: 1, y: 2, width: 30, height: 40 },
      { href: 'data:image/png;base64,AAA', preserveAspectRatio: 'none' },
    );
    expect(s).toBe('<image x="1" y="2" width="30" height="40" href="data:image/png;base64,AAA" preserveAspectRatio="none"/>');
  });
});

describe('renderPageSVG 行距与列表前缀（与画布同规）', () => {
  it('listType bullet：每行前缀 • tspan；number：1. 2.', () => {
    const page = samplePage();
    page.nodes['t'].listType = 'bullet';
    let svg = renderPageSVG(page);
    expect(svg).toContain('>• </tspan>');

    page.nodes['t'].listType = 'number';
    svg = renderPageSVG(page);
    expect(svg).toContain('>1. </tspan>');
    expect(svg).toContain('>2. </tspan>');
  });

  it('lineHeight 2.0：后续行 dy = fontSize*2', () => {
    const page = samplePage();
    const t = page.nodes['t'];
    t.fontSize = 10;
    t.lineHeight = 2;
    const svg = renderPageSVG(page);
    expect(svg).toContain('dy="20"');
  });
});

describe('renderPageSVG 图片裁剪（与 ShapeGlyph 同构）', () => {
  it('image.crop → 嵌套 svg viewBox 取原图局部；无 crop 保持平铺 image', () => {
    const page = samplePage();
    const img = createNode('image', 0, 400, 'img');
    img.width = 200;
    img.height = 100;
    img.image = { dataUrl: 'data:image/png;base64,AAA', naturalWidth: 400, naturalHeight: 200 };
    page.nodes['img'] = img;
    page.nodeOrder.push('img');

    // 无 crop：平铺 <image>
    let svg = renderPageSVG(page);
    expect(svg).toContain('<image');
    expect(svg).not.toContain('viewBox="50 0 200 200"');

    // 有 crop：嵌套 svg viewBox
    img.image = { ...img.image, crop: { x: 0.125, y: 0, width: 0.5, height: 1 } };
    svg = renderPageSVG(page);
    expect(svg).toContain('viewBox="50 0 200 200"');
    expect(svg).toContain('preserveAspectRatio="none"');
  });
});
