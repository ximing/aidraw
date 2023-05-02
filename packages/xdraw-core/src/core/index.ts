// '@gmi/xdraw-core/core' 纯逻辑子路径 barrel：零 React/zustand 依赖（core 层既有约束），
// 宿主无需挂载编辑器即可消费文档模型/工厂/迁移/Transaction/几何/形状注册表。
export * from './model/types';
export * from './model/factories';
export { DOC_VERSION, migrateDoc } from './model/migrate';
export { createInitialState, currentPage } from './state/initial';
export { applyTransaction } from './state/transaction';
export type { Transaction, Step, ApplyResult } from './state/transaction';
export * from './geometry/align';
export * from './geometry/bbox';
export * from './geometry/guides';
export * from './geometry/orthogonal';
export * from './geometry/resize';
export * from './geometry/ruler';
export * from './geometry/waypoints';
export { registerShape, getShape, hasShape, listShapes } from './shapes/registry';
export type { ShapeDef, ShapeRenderSpec } from './shapes/types';
