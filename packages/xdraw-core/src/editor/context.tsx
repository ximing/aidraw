// oxlint-disable react/only-export-components -- context 模块模式：Provider 与其消费 hooks 同文件聚合
import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { EditorStore, EditorStoreApi } from '../store/editorStore';

export interface EditorConfig {
  onOpenDocuments?: () => void;
  onThemeChange?: (t: 'light' | 'dark') => void;
}
interface EditorContextValue {
  store: EditorStoreApi;
  config: EditorConfig;
  theme: 'light' | 'dark';
  portalContainer: HTMLElement | null; // 编辑器根 div（浮层 portal 目标）；首帧为 null
}
const Ctx = createContext<EditorContextValue | null>(null);

export function EditorProvider({ value, children }: { value: EditorContextValue; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function useCtx(): EditorContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('AIDraw: missing EditorProvider');
  return v;
}

/** 与旧 API 签名逐字一致：useEditorStore(selector) */
export function useEditorStore<T>(selector: (s: EditorStore) => T): T {
  return useStore(useCtx().store, selector);
}

/** 非响应式取 store 实例（事件处理/命令函数用） */
export function useEditorStoreApi(): EditorStoreApi {
  return useCtx().store;
}

export function useEditorConfig(): EditorConfig {
  return useCtx().config;
}

export function useEditorTheme(): 'light' | 'dark' {
  return useCtx().theme;
}

/** 浮层 portal 容器；Provider 外（primitive 独立测试）返回 null，调用方自行 fallback */
export function usePortalContainer(): HTMLElement | null {
  return useContext(Ctx)?.portalContainer ?? null;
}
