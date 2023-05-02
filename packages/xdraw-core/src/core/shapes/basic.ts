import type { ShapeNode } from '../model/types';
import { registerShape } from './registry';
import type { ShapeRenderSpec } from './types';

// v0.1 四基础形状：render 几何必须与 v0.1 手写渲染逐像素等价
// （rect rx=4 / ellipse 中心+半径 / diamond 四点 / text 不可见 rect，由 defaults 的 none 保证）

const BASE_DEFAULTS = { width: 120, height: 80, fill: '#ffffff', stroke: '#1e1e1e', strokeWidth: 2 };

function rectRender(n: ShapeNode): ShapeRenderSpec {
  return { kind: 'rect', x: n.x, y: n.y, width: n.width, height: n.height, rx: 4 };
}

registerShape({
  type: 'rect',
  label: '矩形',
  group: '基础',
  defaults: { ...BASE_DEFAULTS },
  render: rectRender,
  icon: () => ({ kind: 'rect', x: 4, y: 3, width: 24, height: 18, rx: 1 }),
});

registerShape({
  type: 'ellipse',
  label: '椭圆',
  group: '基础',
  defaults: { ...BASE_DEFAULTS },
  render: (n) => ({
    kind: 'ellipse',
    cx: n.x + n.width / 2,
    cy: n.y + n.height / 2,
    rx: n.width / 2,
    ry: n.height / 2,
  }),
  icon: () => ({ kind: 'ellipse', cx: 16, cy: 12, rx: 12, ry: 9 }),
});

registerShape({
  type: 'diamond',
  label: '菱形',
  group: '基础',
  defaults: { ...BASE_DEFAULTS },
  render: (n) => ({
    kind: 'polygon',
    points: `${n.x + n.width / 2},${n.y} ${n.x + n.width},${n.y + n.height / 2} ${n.x + n.width / 2},${n.y + n.height} ${n.x},${n.y + n.height / 2}`,
  }),
  icon: () => ({ kind: 'polygon', points: '16,2 29,12 16,22 3,12' }),
});

registerShape({
  type: 'text',
  label: '文本',
  group: '基础',
  defaults: { width: 120, height: 32, fill: 'none', stroke: 'none', strokeWidth: 2 },
  // text 渲染同 rect；fill/stroke 为 none 故不可见、不响应命中（与 v0.1 无形状元素等价）
  render: rectRender,
  icon: () => ({ kind: 'path', d: 'M10 6 h12 M16 6 v14' }), // 32×24 内描边画 "T"
});

// image 节点只经 文件选择/粘贴/拖入 创建（带 dataUrl）；ShapeLibrary 过滤掉它，避免拖出无图空白节点
registerShape({
  type: 'image',
  label: '图片',
  group: '基础',
  defaults: { width: 300, height: 300, fill: 'none', stroke: 'none', strokeWidth: 0 },
  render: (n) => ({ kind: 'image', x: n.x, y: n.y, width: n.width, height: n.height }),
  icon: () => ({ kind: 'path', d: 'M4 20 L12 6 L18 13 L22 8 L28 20 Z' }), // 山形
});
