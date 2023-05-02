import type { ShapeNode } from '../model/types';

/**
 * 声明式形状渲染描述：core 纯函数返回值，绝不进入 EditorState。
 * 由 ShapeGlyph（画布/缩略图）与 renderSpec（SVG 导出）统一消费。
 */
export type ShapeRenderSpec =
  | { kind: 'rect'; x: number; y: number; width: number; height: number; rx?: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'polygon'; points: string }
  | { kind: 'path'; d: string }
  | { kind: 'image'; x: number; y: number; width: number; height: number };

/** 形状定义：注册表条目。icon() 在 32×24 viewBox 坐标系内返回缩略图 spec */
export interface ShapeDef {
  type: string;
  label: string;
  group: '基础' | '流程图';
  defaults: { width: number; height: number; fill: string; stroke: string; strokeWidth: number };
  render(n: ShapeNode): ShapeRenderSpec;
  icon(): ShapeRenderSpec;
}
