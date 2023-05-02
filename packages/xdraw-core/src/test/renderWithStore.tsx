import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createEditorStore } from '../store/editorStore';
import { EditorProvider, type EditorConfig } from '../editor/context';
import type { DiagramDoc } from '../core/model/types';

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
  return { store, ...utils };
}
