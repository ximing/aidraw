// M1 过渡公共 barrel：导出 demo 当前消费的全部符号；Task 8 收窄为受控 API。
// demo 经 alias 消费本包源码，CSS 随入口副作用加载（替代原 main.tsx 的深路径 css import）。
import './index.css';

export { AidrawEditor } from './editor/AidrawEditor';
export { AidrawEditor as App } from './editor/AidrawEditor'; // M3 过渡别名，Task 6 删除
export type { AidrawEditorProps } from './editor/AidrawEditor';
export type { AidrawEditorProps as AppProps } from './editor/AidrawEditor'; // M3 过渡别名，Task 6 删除
export { createHandle } from './editor/handle';
export type { AidrawHandle } from './editor/handle';
export { useEditorStore, useEditorStoreApi, EditorProvider } from './editor/context';
export type { EditorConfig } from './editor/context';
export { createEditorStore } from './store/editorStore';
export type { EditorStore, EditorStoreApi } from './store/editorStore';
export { useStore } from 'zustand'; // M2 过渡：demo DocDrawer 经 api 订阅（M3 受控 API 后移除）
export { createInitialState, currentPage } from './core/state/initial';
export { createId, createDoc, createEdge, createNode } from './core/model/factories';
export { DOC_VERSION } from './core/model/migrate';
export { exportJSON, importJSON, renderPageSVG } from './persistence/export';
export { renderPagePNG } from './persistence/png';
export { ErrorBoundary } from './ui/ErrorBoundary';
export { errors, pushError } from './dev/errors'; // demo dev bridge 的 getErrors 单一错误槽
export * from './core/model/types'; // Doc/EditorState/Page/ShapeNode/Edge/...
export type { Transaction } from './core/state/transaction';
