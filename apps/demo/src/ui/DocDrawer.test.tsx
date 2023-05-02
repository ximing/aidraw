// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { DocDrawer } from './DocDrawer';
import { db } from '../persistence/db';
import { useEditorStore } from '@gmi/xdraw-core/store/editorStore';
import { createInitialState } from '@gmi/xdraw-core/core/state/initial';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(async () => {
  localStorage.clear();
  useEditorStore.setState({
    state: createInitialState(),
    past: [],
    future: [],
    transient: null,
    drawerOpen: true,
  });
  await db.docs.clear();
  await db.meta.clear();
});

afterEach(cleanup);

describe('DocDrawer switchTo', () => {
  it('openDocument 失败（损坏文档）时抽屉保持打开', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // 损坏文档：meta 可见，docs 行校验失败 → openDocument 返回 false
    await db.docs.put({ id: 'bad', doc: { garbage: 1 } as never, updatedAt: 1 });
    await db.meta.put({ id: 'bad', name: 'Bad', updatedAt: 1 });

    render(<DocDrawer />);
    const item = await screen.findByTestId('doc-item-bad');
    fireEvent.click(item);

    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(useEditorStore.getState().drawerOpen).toBe(true);
    warn.mockRestore();
  });
});
