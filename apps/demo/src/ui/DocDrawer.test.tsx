// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { DocDrawer } from './DocDrawer';
import { db } from '../persistence/db';
import { createEditorStore, type EditorStoreApi } from '@gmi/xdraw-core';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let api: EditorStoreApi;

beforeEach(async () => {
  localStorage.clear();
  api = createEditorStore(); // 每用例新 store 实例（替代原单例复位）
  await db.docs.clear();
  await db.meta.clear();
});

afterEach(cleanup);

describe('DocDrawer switchTo', () => {
  it('openDocument 失败（损坏文档）时抽屉保持打开（不调 onClose）', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // 损坏文档：meta 可见，docs 行校验失败 → openDocument 返回 false
    await db.docs.put({ id: 'bad', doc: { garbage: 1 } as never, updatedAt: 1 });
    await db.meta.put({ id: 'bad', name: 'Bad', updatedAt: 1 });

    const onClose = vi.fn();
    render(<DocDrawer api={api} open onClose={onClose} />);
    const item = await screen.findByTestId('doc-item-bad');
    fireEvent.click(item);

    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(onClose).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('open=false 时不渲染', () => {
    render(<DocDrawer api={api} open={false} onClose={() => {}} />);
    expect(screen.queryByTestId('doc-drawer')).toBeNull();
  });
});
