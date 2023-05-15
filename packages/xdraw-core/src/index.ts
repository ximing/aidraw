// 公共 API：受控编辑器组件 + 命令式 handle + store 工厂（高级宿主）+ 文档 JSON 导入导出 + model 类型。
// 纯逻辑（工厂/迁移/Transaction/几何/形状注册表）经 '@gmi/xdraw-core/core' 子路径导出。
// 样式不做副作用注入：宿主显式 import '@gmi/xdraw-core/styles.css'（v0.4 库化裁决）。

export { AidrawEditor } from './editor/AidrawEditor';
export type { AidrawEditorProps } from './editor/AidrawEditor';
export { createHandle } from './editor/handle';
export type { AidrawHandle, HistorySnapshot } from './editor/handle';
export { createEditorStore } from './store/editorStore';
export type { EditorStore, EditorStoreApi, ToolState } from './store/editorStore';
export type { Viewport } from './store/viewport';
export { exportJSON, importJSON } from './persistence/export';
// ErrorBoundary：宿主在编辑器外渲染配套 UI（如 demo DocDrawer）时的崩溃横幅兜底，属合理公共面
export { ErrorBoundary } from './ui/ErrorBoundary';
// demo dev bridge 的 getErrors 单一错误槽（ErrorBoundary 也写入此处）
export { errors, pushError } from './dev/errors';
// model 类型仅作 type 再导出（types.ts 纯类型零运行时）；运行时值走 './core' 子路径，避免双 barrel 值面重复
export type * from './core/model/types'; // DiagramDoc/EditorState/Page/ShapeNode/Edge/Selection/...
export type { Transaction } from './core/state/transaction';
