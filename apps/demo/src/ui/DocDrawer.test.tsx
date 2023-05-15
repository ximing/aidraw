// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { DocDrawer } from './DocDrawer';
import { db } from '../persistence/db';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(async () => {
  localStorage.clear();
  await db.docs.clear();
  await db.meta.clear();
});

afterEach(cleanup);

function renderDrawer(overrides: Partial<Parameters<typeof DocDrawer>[0]> = {}) {
  const props = {
    currentId: 'a',
    onSwitch: vi.fn(async () => {}),
    onClose: vi.fn(),
    onRenameCurrent: vi.fn(),
    ...overrides,
  };
  render(<DocDrawer {...props} />);
  return props;
}

describe('DocDrawer（受控：切换经 onSwitch 由宿主完成）', () => {
  it('点击当前文档直接 onClose，不调 onSwitch', async () => {
    await db.meta.put({ id: 'a', name: 'A', updatedAt: 1 });
    const props = renderDrawer();

    fireEvent.click(await screen.findByTestId('doc-item-a'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onSwitch).not.toHaveBeenCalled();
  });

  it('点击其他文档调用 onSwitch(id)，不自行关抽屉（开关由 App 决定）', async () => {
    await db.meta.put({ id: 'a', name: 'A', updatedAt: 1 });
    await db.meta.put({ id: 'b', name: 'B', updatedAt: 2 });
    const props = renderDrawer();

    fireEvent.click(await screen.findByTestId('doc-item-b'));
    await waitFor(() => expect(props.onSwitch).toHaveBeenCalledWith('b'));
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('重命名当前文档：renameDocument 落库 + onRenameCurrent 回传新名', async () => {
    const doc = { version: 2, name: 'A', pages: [{ id: 'p1', name: 'P1', nodes: {}, nodeOrder: [], edges: {}, edgeOrder: [] }] };
    await db.docs.put({ id: 'a', doc: doc as never, updatedAt: 1 });
    await db.meta.put({ id: 'a', name: 'A', updatedAt: 1 });
    const props = renderDrawer();

    fireEvent.click(await screen.findByTestId('doc-rename-a'));
    const input = await screen.findByTestId('doc-rename-input');
    fireEvent.change(input, { target: { value: 'New' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(props.onRenameCurrent).toHaveBeenCalledWith('New'));
    expect((await db.meta.get('a'))?.name).toBe('New');
    expect((await db.docs.get('a'))?.doc.name).toBe('New');
  });

  it('删除走应用内确认弹窗：取消不删，确认才删', async () => {
    const doc = { version: 2, name: 'B', pages: [{ id: 'p1', name: 'P1', nodes: {}, nodeOrder: [], edges: {}, edgeOrder: [] }] };
    await db.docs.put({ id: 'b', doc: doc as never, updatedAt: 2 });
    await db.meta.put({ id: 'a', name: 'A', updatedAt: 1 });
    await db.meta.put({ id: 'b', name: 'B', updatedAt: 2 });
    renderDrawer();

    fireEvent.click(await screen.findByTestId('doc-delete-b'));
    const dialog = await screen.findByTestId('doc-delete-confirm');
    // 取消：文档仍在，弹窗关闭
    fireEvent.click(screen.getByTestId('doc-delete-cancel'));
    await waitFor(() => expect(screen.queryByTestId('doc-delete-confirm')).toBeNull());
    expect(await db.docs.get('b')).toBeDefined();

    // 确认：文档双表删除
    fireEvent.click(screen.getByTestId('doc-delete-b'));
    await screen.findByTestId('doc-delete-confirm');
    fireEvent.click(screen.getByTestId('doc-delete-ok'));
    await waitFor(() => expect(screen.queryByTestId('doc-delete-confirm')).toBeNull());
    expect(await db.docs.get('b')).toBeUndefined();
    expect(await db.meta.get('b')).toBeUndefined();
    expect(dialog).toBeTruthy();
  });
});
