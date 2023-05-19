import { afterEach } from 'vitest';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createEditorStore } from '../store/editorStore';
import { EditorProvider, type EditorConfig } from '../editor/context';
import { registerInstance, updateInstanceRoot } from '../editor/activeInstance';
import type { DiagramDoc } from '../core/model/types';

// 渲染即注册实例（root=渲染容器）：组件内 getInstanceRoot 查询画布等 DOM 时不落空，
// 行为与真实 AidrawEditor 挂载一致；用例间自动注销
const unregisters: Array<() => void> = [];
afterEach(() => {
  while (unregisters.length) unregisters.pop()!();
});

/** 测试渲染助手：每用例新 store 实例（无单例复位），断言用返回的 store.getState() */
export function renderWithStore(
  ui: ReactElement,
  opts: { doc?: DiagramDoc; config?: EditorConfig; theme?: 'light' | 'dark' } = {},
) {
  const store = createEditorStore(opts.doc);
  const utils = render(
    <EditorProvider value={{ store, config: opts.config ?? {}, theme: opts.theme ?? 'light', portalContainer: null }}>
      {ui}
    </EditorProvider>,
  );
  const off = registerInstance(store);
  updateInstanceRoot(store, utils.container);
  unregisters.push(off);
  return { store, ...utils };
}
