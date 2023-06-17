import type { ShapeNode } from '../model/types';
import type { ShapeRenderSpec } from './types';
import { registerShape } from './registry';

// v0.2 N2 流程图形状：几何以单位坐标(0-1)描述，render 时按节点实际宽高换算。
// icon() 复用同一 render：把形状画进 32×24 内的一个虚拟节点盒，保证缩略图与画布同形。

const FLOW_DEFAULTS = { fill: '#ffffff', stroke: '#1e1e1e', strokeWidth: 2 };

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** 单位多边形(0-1 坐标) → 节点实际点列 */
function poly(units: [number, number][]): (n: ShapeNode) => ShapeRenderSpec {
  return (n) => ({
    kind: 'polygon',
    points: units.map(([ux, uy]) => `${round2(n.x + ux * n.width)},${round2(n.y + uy * n.height)}`).join(' '),
  });
}

/** 五角星单位点列：外半径 0.5、内半径 0.2，顶点朝上 */
function starUnits(): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.5 : 0.2;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]);
  }
  return pts;
}

/** 单位点列绕中心 (0.5,0.5) 旋转 deg 度 */
function rotateUnits(units: [number, number][], deg: number): [number, number][] {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return units.map(([ux, uy]) => {
    const dx = ux - 0.5;
    const dy = uy - 0.5;
    return [0.5 + dx * c - dy * s, 0.5 + dx * s + dy * c];
  });
}

type Cmd =
  | ['M', number, number]
  | ['L', number, number]
  | ['C', number, number, number, number, number, number]
  | ['Q', number, number, number, number]
  | ['H', number]
  | ['V', number]
  | ['Z'];

/** 单位坐标 path 命令 → 节点实际 d 字符串（H/V 参数亦为 0-1 单位） */
function pathUnits(cmds: Cmd[]): (n: ShapeNode) => ShapeRenderSpec {
  return (n) => {
    const X = (u: number) => round2(n.x + u * n.width);
    const Y = (v: number) => round2(n.y + v * n.height);
    const d = cmds
      .map((c) => {
        switch (c[0]) {
          case 'M':
            return `M ${X(c[1])},${Y(c[2])}`;
          case 'L':
            return `L ${X(c[1])},${Y(c[2])}`;
          case 'C':
            return `C ${X(c[1])},${Y(c[2])} ${X(c[3])},${Y(c[4])} ${X(c[5])},${Y(c[6])}`;
          case 'Q':
            return `Q ${X(c[1])},${Y(c[2])} ${X(c[3])},${Y(c[4])}`;
          case 'H':
            return `H ${X(c[1])}`;
          case 'V':
            return `V ${Y(c[1])}`;
          case 'Z':
            return 'Z';
        }
      })
      .join(' ');
    return { kind: 'path', d };
  };
}

/** icon 用虚拟节点：仅需几何字段，其余补默认值 */
function iconNode(x: number, y: number, w: number, h: number): ShapeNode {
  return { id: 'icon', type: '', x, y, width: w, height: h, fill: '', stroke: '', strokeWidth: 0,
    text: '', fontSize: 0, groupId: null, rotation: 0, textAlign: 'center', textStyles: [],
    locked: false, lineHeight: 1.2, listType: 'none', hidden: false };
}

/** 32×24 内的 icon 盒：宽形 30×20、方形 20×20 */
const ICON_WIDE = iconNode(1, 2, 30, 20);
const ICON_SQUARE = iconNode(6, 2, 20, 20);

interface FlowSpec {
  type: string;
  label: string;
  width: number;
  height: number;
  render: (n: ShapeNode) => ShapeRenderSpec;
  iconBox?: ShapeNode;
}

function def(spec: FlowSpec): void {
  const box = spec.iconBox ?? (spec.width >= spec.height ? ICON_WIDE : ICON_SQUARE);
  registerShape({
    type: spec.type,
    label: spec.label,
    group: '流程图',
    defaults: { width: spec.width, height: spec.height, ...FLOW_DEFAULTS },
    render: spec.render,
    icon: () => spec.render(box),
  });
}

// ---------- 多边形 ----------

def({
  type: 'triangle', label: '三角形', width: 120, height: 80,
  render: poly([[0.5, 0], [1, 1], [0, 1]]),
});

def({
  type: 'hexagon', label: '六边形', width: 120, height: 80,
  render: poly([[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]]),
});

def({
  type: 'pentagon', label: '五边形', width: 120, height: 80,
  render: poly([[0.5, 0], [1, 0.38], [0.81, 1], [0.19, 1], [0, 0.38]]),
});

def({
  type: 'parallelogram', label: '平行四边形', width: 120, height: 80,
  render: poly([[0.25, 0], [1, 0], [0.75, 1], [0, 1]]),
});

def({
  type: 'trapezoid', label: '梯形', width: 120, height: 80,
  render: poly([[0.2, 0], [0.8, 0], [1, 1], [0, 1]]),
});

def({
  type: 'star', label: '星形', width: 100, height: 100,
  render: poly(starUnits()),
});

const ARROW_RIGHT_UNITS: [number, number][] = [
  [0, 0.25], [0.6, 0.25], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.75], [0, 0.75],
];

def({ type: 'arrow-right', label: '右箭头', width: 120, height: 80, render: poly(ARROW_RIGHT_UNITS) });

def({
  type: 'arrow-left', label: '左箭头', width: 120, height: 80,
  render: poly(ARROW_RIGHT_UNITS.map(([ux, uy]) => [1 - ux, uy])),
});

const PLUS_UNITS: [number, number][] = [
  [0.35, 0], [0.65, 0], [0.65, 0.35], [1, 0.35], [1, 0.65], [0.65, 0.65],
  [0.65, 1], [0.35, 1], [0.35, 0.65], [0, 0.65], [0, 0.35], [0.35, 0.35],
];

def({ type: 'plus', label: '加号', width: 100, height: 100, render: poly(PLUS_UNITS) });

def({ type: 'cross', label: '叉形', width: 100, height: 100, render: poly(rotateUnits(PLUS_UNITS, 45)) });

// ---------- path 形状 ----------

// 圆柱：顶椭圆弧 + 两侧竖线 + 底弧（ry = h*0.12），再补顶面前半弧使轮廓完整
def({
  type: 'cylinder', label: '圆柱', width: 100, height: 100,
  render: (n) => {
    const rx = round2(n.width / 2);
    const ry = round2(n.height * 0.12);
    const x0 = round2(n.x);
    const x1 = round2(n.x + n.width);
    const yT = round2(n.y + ry);
    const yB = round2(n.y + n.height - ry);
    return {
      kind: 'path',
      d: `M ${x0},${yT} A ${rx},${ry} 0 0 1 ${x1},${yT} L ${x1},${yB} A ${rx},${ry} 0 0 1 ${x0},${yB} Z` +
        ` M ${x0},${yT} A ${rx},${ry} 0 0 0 ${x1},${yT}`,
    };
  },
});

// 云：5 段三次贝塞尔围合，底边直线闭合
def({
  type: 'cloud', label: '云', width: 120, height: 80,
  render: pathUnits([
    ['M', 0.28, 0.78],
    ['C', 0.1, 0.78, 0.02, 0.62, 0.1, 0.48],
    ['C', 0.02, 0.3, 0.18, 0.14, 0.34, 0.24],
    ['C', 0.42, 0.06, 0.66, 0.04, 0.74, 0.22],
    ['C', 0.9, 0.1, 1, 0.3, 0.94, 0.46],
    ['C', 1, 0.62, 0.92, 0.78, 0.72, 0.78],
    ['Z'],
  ]),
});

// 便签：矩形右上折角（折角边长固定 20px，小尺寸收缩）+ 折线
def({
  type: 'note', label: '便签', width: 120, height: 80,
  render: (n) => {
    const f = Math.min(20, round2(n.width * 0.3), round2(n.height * 0.5));
    const x = round2(n.x);
    const y = round2(n.y);
    const xF = round2(n.x + n.width - f);
    const x1 = round2(n.x + n.width);
    const yF = round2(n.y + f);
    const y1 = round2(n.y + n.height);
    return {
      kind: 'path',
      d: `M ${x},${y} H ${xF} L ${x1},${yF} V ${y1} H ${x} Z M ${xF},${y} V ${yF} H ${x1}`,
    };
  },
});

// 对话气泡：圆角矩形（占上 3/4）+ 左下尖角
def({
  type: 'callout', label: '对话气泡', width: 120, height: 80,
  render: (n) => {
    const cr = round2(Math.min(n.width, n.height) * 0.12);
    const x = round2(n.x);
    const y = round2(n.y);
    const x1 = round2(n.x + n.width);
    const y1 = round2(n.y + n.height);
    const by = round2(n.y + n.height * 0.75);
    const tipX = round2(n.x + n.width * 0.15);
    const baseL = round2(n.x + n.width * 0.22);
    const baseR = round2(n.x + n.width * 0.38);
    return {
      kind: 'path',
      d: `M ${x + cr},${y} H ${x1 - cr} Q ${x1},${y} ${x1},${y + cr} V ${by - cr} Q ${x1},${by} ${x1 - cr},${by}` +
        ` H ${baseR} L ${tipX},${y1} L ${baseL},${by} H ${x + cr} Q ${x},${by} ${x},${by - cr}` +
        ` V ${y + cr} Q ${x},${y} ${x + cr},${y} Z`,
    };
  },
});

// 右大括号 }：竖向，脊在左、中尖向右；终端臂厚 6% 高，脊厚 12% 宽
def({
  type: 'brace', label: '大括号', width: 60, height: 120,
  iconBox: iconNode(11, 1, 10, 22),
  render: pathUnits([
    ['M', 0.32, 0],
    ['C', 0.52, 0, 0.58, 0.04, 0.58, 0.14],
    ['L', 0.58, 0.35],
    ['C', 0.58, 0.45, 0.7, 0.485, 0.95, 0.5],
    ['C', 0.7, 0.515, 0.58, 0.55, 0.58, 0.65],
    ['L', 0.58, 0.86],
    ['C', 0.58, 0.96, 0.52, 1, 0.32, 1],
    ['L', 0.32, 0.94],
    ['C', 0.44, 0.94, 0.46, 0.92, 0.46, 0.84],
    ['L', 0.46, 0.64],
    ['C', 0.46, 0.56, 0.55, 0.51, 0.8, 0.5],
    ['C', 0.55, 0.49, 0.46, 0.44, 0.46, 0.36],
    ['L', 0.46, 0.16],
    ['C', 0.46, 0.08, 0.44, 0.06, 0.32, 0.06],
    ['Z'],
  ]),
});

// 文档：矩形 + 底部波浪（两段二次贝塞尔）
def({
  type: 'document', label: '文档', width: 100, height: 120,
  iconBox: iconNode(7, 1, 18, 22),
  render: pathUnits([
    ['M', 0, 0],
    ['H', 1],
    ['V', 0.88],
    ['Q', 0.75, 1, 0.5, 0.88],
    ['Q', 0.25, 0.76, 0, 0.88],
    ['Z'],
  ]),
});
