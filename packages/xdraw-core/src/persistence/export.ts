import type { AnchorPosition, CropRect, DiagramDoc, Edge, EdgeEndpoint, LineStyle, Page, Point, ShapeNode, ShapeType, TextRange } from '../core/model/types';
import { migrateDoc } from '../core/model/migrate';
import { segmentTextLines } from '../core/model/textstyle';
import { lineDy, linePrefix } from '../core/model/textlayout';
import { endpointFloat, nodeBBox, unionBBox } from '../core/geometry/bbox';
import { edgePath, pathMidpoint, routeWithWaypoints } from '../core/geometry/waypoints';
import { getShape, hasShape } from '../core/shapes/registry';
import type { ShapeRenderSpec } from '../core/shapes/types';
import '../core/shapes/basic'; // 副作用导入：保证内置形状已注册
import '../core/shapes/flow';

// ---------- JSON 导出/导入 ----------

export function exportJSON(doc: DiagramDoc): string {
  return JSON.stringify(doc, null, 2);
}

const ANCHORS: readonly AnchorPosition[] = ['top', 'right', 'bottom', 'left'];
const TEXT_ALIGNS = ['left', 'center', 'right'] as const;
const LIST_TYPES = ['none', 'bullet', 'number'] as const;
const LINE_STYLES: readonly LineStyle[] = ['orthogonal', 'straight', 'curved'];

function fail(msg: string): never {
  throw new Error(`invalid diagram JSON: ${msg}`);
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function reqStr(v: unknown, what: string): string {
  if (typeof v !== 'string') fail(`${what} must be a string`);
  return v;
}

function reqNum(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${what} must be a finite number`);
  return v;
}

function reqBool(v: unknown, what: string): boolean {
  if (typeof v !== 'boolean') fail(`${what} must be a boolean`);
  return v;
}

// 旧版本字段缺省由 migrateDoc 补齐；此处仅对伪报 v2 的数据做兜底默认，存在则严格校验
function optBool(v: unknown, dflt: boolean, what: string): boolean {
  return v === undefined ? dflt : reqBool(v, what);
}

function parseTextAlign(v: unknown, what: string): ShapeNode['textAlign'] {
  if (v === undefined) return 'center';
  if (typeof v !== 'string' || !(TEXT_ALIGNS as readonly string[]).includes(v)) fail(`${what} invalid: ${String(v)}`);
  return v as ShapeNode['textAlign'];
}

function parseListType(v: unknown, what: string): ShapeNode['listType'] {
  if (v === undefined) return 'none';
  if (typeof v !== 'string' || !(LIST_TYPES as readonly string[]).includes(v)) fail(`${what} invalid: ${String(v)}`);
  return v as ShapeNode['listType'];
}

function parseLineStyle(v: unknown, what: string): LineStyle {
  if (v === undefined) return 'orthogonal';
  if (typeof v !== 'string' || !LINE_STYLES.includes(v as LineStyle)) fail(`${what} invalid: ${v}`);
  return v as LineStyle;
}

function parseTextStyles(v: unknown, what: string): TextRange[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) fail(`${what} must be an array`);
  return v.map((r, i) => {
    if (!isObj(r)) fail(`${what}[${i}] must be an object`);
    const range: TextRange = {
      start: reqNum(r.start, `${what}[${i}].start`),
      end: reqNum(r.end, `${what}[${i}].end`),
    };
    if (r.bold !== undefined) range.bold = reqBool(r.bold, `${what}[${i}].bold`);
    if (r.italic !== undefined) range.italic = reqBool(r.italic, `${what}[${i}].italic`);
    if (r.fontSize !== undefined) range.fontSize = reqNum(r.fontSize, `${what}[${i}].fontSize`);
    if (r.color !== undefined) range.color = reqStr(r.color, `${what}[${i}].color`);
    return range;
  });
}

function parseImage(v: unknown, what: string): ShapeNode['image'] {
  if (v === undefined) return undefined;
  if (!isObj(v)) fail(`${what} must be an object`);
  const dataUrl = reqStr(v.dataUrl, `${what}.dataUrl`);
  if (!dataUrl.startsWith('data:image/')) fail(`${what}.dataUrl must start with data:image/`);
  const crop = parseCrop(v.crop, `${what}.crop`);
  return {
    dataUrl,
    naturalWidth: reqNum(v.naturalWidth, `${what}.naturalWidth`),
    naturalHeight: reqNum(v.naturalHeight, `${what}.naturalHeight`),
    ...(crop !== undefined ? { crop } : {}),
  };
}

// crop：可选；存在时四字段齐全且在 [0,1]，width/height > 0（v3 起）
function parseCrop(v: unknown, what: string): CropRect | undefined {
  if (v === undefined) return undefined;
  if (!isObj(v)) fail(`${what} must be an object`);
  const x = optUnit(v.x, `${what}.x`);
  const y = optUnit(v.y, `${what}.y`);
  const width = optUnit(v.width, `${what}.width`);
  const height = optUnit(v.height, `${what}.height`);
  if (x === undefined || y === undefined || width === undefined || height === undefined) {
    fail(`${what} requires x/y/width/height in [0,1]`);
  }
  if (width <= 0 || height <= 0) fail(`${what}.width/height must be > 0`);
  return { x, y, width, height };
}

function parseWaypoints(v: unknown, what: string): Point[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) fail(`${what} must be an array`);
  return v.map((p, i) => {
    if (!isObj(p)) fail(`${what}[${i}] must be an object`);
    return { x: reqNum(p.x, `${what}[${i}].x`), y: reqNum(p.y, `${what}[${i}].y`) };
  });
}

function parseNode(key: string, raw: unknown): ShapeNode {
  if (!isObj(raw)) fail(`node ${key} must be an object`);
  // 未知 type 宽容放行（渲染由 shape 注册表兜底，Task 3）；仅要求非空字符串
  const type = reqStr(raw.type, `node ${key}.type`);
  if (type === '') fail(`node ${key}.type must be a non-empty string`);
  const groupId = raw.groupId;
  if (groupId !== null && typeof groupId !== 'string') fail(`node ${key}.groupId must be string|null`);
  const image = parseImage(raw.image, `node ${key}.image`);
  return {
    id: reqStr(raw.id, `node ${key}.id`),
    type: type as ShapeType,
    x: reqNum(raw.x, `node ${key}.x`),
    y: reqNum(raw.y, `node ${key}.y`),
    width: reqNum(raw.width, `node ${key}.width`),
    height: reqNum(raw.height, `node ${key}.height`),
    fill: reqStr(raw.fill, `node ${key}.fill`),
    stroke: reqStr(raw.stroke, `node ${key}.stroke`),
    strokeWidth: reqNum(raw.strokeWidth, `node ${key}.strokeWidth`),
    text: reqStr(raw.text, `node ${key}.text`),
    fontSize: reqNum(raw.fontSize, `node ${key}.fontSize`),
    groupId,
    rotation: reqNum(raw.rotation, `node ${key}.rotation`),
    textAlign: parseTextAlign(raw.textAlign, `node ${key}.textAlign`),
    textStyles: parseTextStyles(raw.textStyles, `node ${key}.textStyles`),
    // v3 字段：旧导出缺省走默认（migrateDoc 通常已补齐，此处兜底伪报版本的数据）
    locked: optBool(raw.locked, false, `node ${key}.locked`),
    lineHeight: raw.lineHeight === undefined ? 1.2 : reqNum(raw.lineHeight, `node ${key}.lineHeight`),
    listType: parseListType(raw.listType, `node ${key}.listType`),
    // v4 字段：hidden 同 locked 兜底；name 可选——非字符串降级为缺席（不拒绝整份文档）
    hidden: optBool(raw.hidden, false, `node ${key}.hidden`),
    ...(typeof raw.name === 'string' ? { name: raw.name } : {}),
    ...(image !== undefined ? { image } : {}),
  };
}

// fx/fy 浮动锚点：可选，存在时必须是 [0,1] 有限数
function optUnit(v: unknown, what: string): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) {
    fail(`${what} must be a finite number in [0,1]`);
  }
  return v;
}

function parseEndpoint(raw: unknown, what: string): EdgeEndpoint {
  if (!isObj(raw)) fail(`${what} must be an object`);
  const anchor = reqStr(raw.anchor, `${what}.anchor`);
  if (!ANCHORS.includes(anchor as AnchorPosition)) fail(`${what}.anchor invalid: ${anchor}`);
  const fx = optUnit(raw.fx, `${what}.fx`);
  const fy = optUnit(raw.fy, `${what}.fy`);
  return {
    nodeId: reqStr(raw.nodeId, `${what}.nodeId`),
    anchor: anchor as AnchorPosition,
    ...(fx !== undefined ? { fx } : {}),
    ...(fy !== undefined ? { fy } : {}),
  };
}

function parseEdge(key: string, raw: unknown): Edge {
  if (!isObj(raw)) fail(`edge ${key} must be an object`);
  return {
    id: reqStr(raw.id, `edge ${key}.id`),
    source: parseEndpoint(raw.source, `edge ${key}.source`),
    target: parseEndpoint(raw.target, `edge ${key}.target`),
    stroke: reqStr(raw.stroke, `edge ${key}.stroke`),
    strokeWidth: reqNum(raw.strokeWidth, `edge ${key}.strokeWidth`),
    arrowEnd: reqBool(raw.arrowEnd, `edge ${key}.arrowEnd`),
    label: reqStr(raw.label, `edge ${key}.label`),
    waypoints: parseWaypoints(raw.waypoints, `edge ${key}.waypoints`),
    lineStyle: parseLineStyle(raw.lineStyle, `edge ${key}.lineStyle`),
    dash: optBool(raw.dash, false, `edge ${key}.dash`),
    arrowStart: optBool(raw.arrowStart, false, `edge ${key}.arrowStart`),
  };
}

/** z 序数组：去悬空/重复引用，补齐遗漏的实体 id（宽松修复而非拒绝） */
function normalizeOrder(raw: unknown, ids: string[], what: string): string[] {
  if (!Array.isArray(raw)) fail(`${what} must be an array`);
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string') fail(`${what} entries must be strings`);
    if (ids.includes(v) && !out.includes(v)) out.push(v);
  }
  for (const id of ids) if (!out.includes(id)) out.push(id);
  return out;
}

function parsePage(raw: unknown, index: number): Page {
  if (!isObj(raw)) fail(`page ${index} must be an object`);
  const id = reqStr(raw.id, `page ${index}.id`);
  const name = reqStr(raw.name, `page ${index}.name`);
  if (!isObj(raw.nodes)) fail(`page ${id}.nodes must be an object`);
  if (!isObj(raw.edges)) fail(`page ${id}.edges must be an object`);
  const nodes: Record<string, ShapeNode> = {};
  for (const [key, val] of Object.entries(raw.nodes)) {
    const n = parseNode(key, val);
    nodes[n.id] = n;
  }
  const edges: Record<string, Edge> = {};
  for (const [key, val] of Object.entries(raw.edges)) {
    const e = parseEdge(key, val);
    edges[e.id] = e;
  }
  for (const e of Object.values(edges)) {
    if (!nodes[e.source.nodeId] || !nodes[e.target.nodeId]) {
      fail(`edge ${e.id} references a missing node`);
    }
  }
  return {
    id,
    name,
    nodes,
    edges,
    nodeOrder: normalizeOrder(raw.nodeOrder, Object.keys(nodes), `page ${id}.nodeOrder`),
    edgeOrder: normalizeOrder(raw.edgeOrder, Object.keys(edges), `page ${id}.edgeOrder`),
  };
}

/**
 * 解析并校验文档 JSON；结构不合法抛 Error。返回全新对象（不信任输入引用）。
 * 单入口加载路径：JSON.parse → migrateDoc（旧版本补默认值）→ 逐字段校验。
 */
export function importJSON(json: string): DiagramDoc {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    fail('not valid JSON');
  }
  if (!isObj(raw)) fail('root must be an object');
  if (!Array.isArray(raw.pages) || raw.pages.length === 0) fail('pages missing or empty');
  if (raw.version !== undefined) reqNum(raw.version, 'version');
  const migrated = migrateDoc(raw as unknown as DiagramDoc);
  return { version: migrated.version, name: migrated.name, pages: migrated.pages.map(parsePage) };
}

// ---------- SVG 导出（纯字符串，镜像 NodeView/EdgeView 的几何计算） ----------

const PAD = 40;
export const EXPORT_BG = '#ffffff';
const TEXT_COLOR = '#1e1e1e';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** ShapeRenderSpec → SVG 元素字符串；几何与 ShapeGlyph 渲染一致 */
export function renderSpec(s: ShapeRenderSpec, extra: Record<string, unknown>): string {
  const attrs = Object.entries(extra)
    .map(([k, v]) => ` ${k}="${esc(String(v))}"`)
    .join('');
  switch (s.kind) {
    case 'rect':
      return `<rect x="${num(s.x)}" y="${num(s.y)}" width="${num(s.width)}" height="${num(s.height)}"${s.rx !== undefined ? ` rx="${num(s.rx)}"` : ''}${attrs}/>`;
    case 'ellipse':
      return `<ellipse cx="${num(s.cx)}" cy="${num(s.cy)}" rx="${num(s.rx)}" ry="${num(s.ry)}"${attrs}/>`;
    case 'polygon':
      return `<polygon points="${s.points}"${attrs}/>`;
    case 'path':
      return `<path d="${esc(s.d)}"${attrs}/>`;
    case 'image':
      return `<image x="${num(s.x)}" y="${num(s.y)}" width="${num(s.width)}" height="${num(s.height)}"${attrs}/>`;
  }
}

/** 与 NodeView 共用同一份锚点计算：textAlign → 锚点 x 与 text-anchor */
function textAnchor(n: ShapeNode): { x: number; anchor: 'start' | 'middle' | 'end' } {
  if (n.textAlign === 'left') return { x: n.x + 6, anchor: 'start' };
  if (n.textAlign === 'right') return { x: n.x + n.width - 6, anchor: 'end' };
  return { x: n.x + n.width / 2, anchor: 'middle' };
}

function spanStyleAttrs(s: Partial<TextRange>): string {
  let out = '';
  if (s.bold) out += ' font-weight="bold"';
  if (s.italic) out += ' font-style="italic"';
  if (s.fontSize !== undefined) out += ` font-size="${num(s.fontSize)}"`;
  if (s.color !== undefined) out += ` fill="${esc(s.color)}"`;
  return out;
}

/**
 * 节点文本 → <text> 字符串。与 NodeView 共用 core 的 segmentTextLines / lineDy / linePrefix：
 * 行首 tspan 带 x/dy（dy = fontSize×lineHeight），行内续段仅带样式属性；
 * 空行补占位 tspan 保持行高；listType 前缀为渲染态 tspan（不进 node.text）。
 */
function textSpans(n: ShapeNode): string {
  const { x: ax, anchor } = textAnchor(n);
  const cy = n.y + n.height / 2;
  const spans = segmentTextLines(n.text, n.textStyles)
    .map((segs, i) => {
      const pos = ` x="${num(ax)}" dy="${i === 0 ? 0 : num(lineDy(n))}"`;
      const prefix = linePrefix(n.listType, i);
      if (segs.length === 0 && !prefix) return `<tspan${pos}></tspan>`;
      const head = prefix ? `<tspan${pos}>${esc(prefix)}</tspan>` : '';
      return (
        head +
        segs
          .map((s, j) => `<tspan${j === 0 && !prefix ? pos : ''}${spanStyleAttrs(s.style)}>${esc(s.text)}</tspan>`)
          .join('')
      );
    })
    .join('');
  return `<text x="${num(ax)}" y="${num(cy)}" text-anchor="${anchor}" dominant-baseline="central" font-size="${num(n.fontSize)}" font-family="sans-serif" fill="${TEXT_COLOR}">${spans}</text>`;
}

function nodeSVG(n: ShapeNode): string {
  const cx = n.x + n.width / 2;
  const cy = n.y + n.height / 2;
  // 未注册 type 跳过形状（同 v0.1 宽容行为），仅输出文字
  // image 无 fill/stroke：href 取节点 dataUrl，preserveAspectRatio 与 ShapeGlyph 一致；
  // 有 crop 时与 ShapeGlyph 同构：嵌套 svg viewBox 取原图局部
  let shape = '';
  if (n.image?.crop && hasShape(n.type)) {
    const s = getShape(n.type).render(n);
    if (s.kind === 'image') {
      const { dataUrl, naturalWidth: nw, naturalHeight: nh, crop } = n.image;
      const vb = `${num(crop.x * nw)} ${num(crop.y * nh)} ${num(crop.width * nw)} ${num(crop.height * nh)}`;
      shape =
        `<svg x="${num(s.x)}" y="${num(s.y)}" width="${num(s.width)}" height="${num(s.height)}" viewBox="${vb}" preserveAspectRatio="none">` +
        `<image href="${esc(dataUrl)}" x="0" y="0" width="${num(nw)}" height="${num(nh)}" preserveAspectRatio="none"/>` +
        `</svg>`;
    }
  } else {
    const extra: Record<string, unknown> = n.image
      ? { href: n.image.dataUrl, preserveAspectRatio: 'none' }
      : { fill: n.fill, stroke: n.stroke, 'stroke-width': num(n.strokeWidth) };
    shape = hasShape(n.type) ? renderSpec(getShape(n.type).render(n), extra) : '';
  }
  const text = n.text ? textSpans(n) : '';
  const inner = shape + text;
  // 与 NodeView 一致：rotation 绕节点中心旋转，0 时省略 transform
  return n.rotation ? `<g transform="rotate(${num(n.rotation)} ${num(cx)} ${num(cy)})">${inner}</g>` : inner;
}

function edgeSVG(page: Page, e: Edge): string {
  const source = page.nodes[e.source.nodeId];
  const target = page.nodes[e.target.nodeId];
  if (!source || !target) return '';
  const pts = routeWithWaypoints(
    { bbox: nodeBBox(source), anchor: e.source.anchor, float: endpointFloat(e.source) },
    { bbox: nodeBBox(target), anchor: e.target.anchor, float: endpointFloat(e.target) },
    e.waypoints,
  );
  const dash = e.dash ? ' stroke-dasharray="8 4"' : '';
  const markerStart = e.arrowStart ? ' marker-start="url(#arrow)"' : '';
  const markerEnd = e.arrowEnd ? ' marker-end="url(#arrow)"' : '';
  let label = '';
  if (e.label) {
    // 与 EdgeView 一致：路径中点、font-size 12、白色描边衬底保证压线可读
    const mid = pathMidpoint(pts);
    const lines = e.label
      .split('\n')
      .map((line, i) => `<tspan x="${num(mid.x)}" dy="${i === 0 ? 0 : num(12 * 1.2)}">${esc(line)}</tspan>`)
      .join('');
    label = `<text x="${num(mid.x)}" y="${num(mid.y)}" text-anchor="middle" dominant-baseline="central" font-size="12" font-family="sans-serif" fill="${TEXT_COLOR}" stroke="#ffffff" stroke-width="3" paint-order="stroke">${lines}</text>`;
  }
  return `<path d="${edgePath(pts, e.lineStyle)}" fill="none" stroke="${esc(e.stroke)}" stroke-width="${num(e.strokeWidth)}"${dash}${markerStart}${markerEnd}/>` + label;
}

/** 页面导出区域（含 PAD 边距）；空页回退 800x600。SVG/PNG 导出共用同一 bbox，保证尺寸一致。
 *  hidden 节点（v4）不计入导出区域 */
export function pageExportBBox(page: Page): { x: number; y: number; width: number; height: number } {
  const nodes = page.nodeOrder
    .map((id) => page.nodes[id])
    .filter((n): n is ShapeNode => n !== undefined && !n.hidden);
  const bb = nodes.length > 0 ? unionBBox(nodes.map(nodeBBox)) : { x: 0, y: 0, width: 800, height: 600 };
  return { x: bb.x - PAD, y: bb.y - PAD, width: bb.width + PAD * 2, height: bb.height + PAD * 2 };
}

export function renderPageSVG(page: Page): string {
  // hidden 节点不导出；任一端 hidden 的边连带排除（与画布渲染同规）
  const nodes = page.nodeOrder
    .map((id) => page.nodes[id])
    .filter((n): n is ShapeNode => n !== undefined && !n.hidden);
  const { x, y, width: w, height: h } = pageExportBBox(page);
  const edges = page.edgeOrder
    .map((id) => page.edges[id])
    .filter((e): e is Edge => e !== undefined)
    .filter((e) => !page.nodes[e.source.nodeId]?.hidden && !page.nodes[e.target.nodeId]?.hidden)
    .map((e) => edgeSVG(page, e))
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(w)}" height="${num(h)}" viewBox="${num(x)} ${num(y)} ${num(w)} ${num(h)}">` +
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke"/></marker></defs>` +
    `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${EXPORT_BG}"/>` +
    edges +
    nodes.map(nodeSVG).join('') +
    `</svg>`
  );
}
