import type { ShapeDef } from './types';

const defs = new Map<string, ShapeDef>();

export function registerShape(def: ShapeDef): void {
  defs.set(def.type, def);
}

/** 未注册 type 显式抛错（渲染期由 ErrorBoundary 兜底） */
export function getShape(type: string): ShapeDef {
  const d = defs.get(type);
  if (!d) throw new Error(`unregistered shape type: ${type}`);
  return d;
}

export function hasShape(type: string): boolean {
  return defs.has(type);
}

/** 按注册序返回全部形状定义 */
export function listShapes(): ShapeDef[] {
  return [...defs.values()];
}
