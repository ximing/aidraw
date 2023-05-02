// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react';
import { createDoc, createNode, type EditorState, type Transaction } from '@gmi/xdraw-core/core';
import { App } from './App';

// persistence 全 mock：本文件只断言 App 的受控接线（恢复/保存调度/切换重挂载），db 语义在 persistence 自有测试覆盖
const mocks = vi.hoisted(() => ({
  loadCurrentDocument: vi.fn(),
  scheduleSave: vi.fn(),
  flushSave: vi.fn(),
  loadDocumentById: vi.fn(),
  createDocument: vi.fn(),
  setCurrentDocId: vi.fn(),
  listDocuments: vi.fn(),
  renameDocument: vi.fn(),
  deleteDocument: vi.fn(),
}));

vi.mock('./persistence/autosave', () => ({
  loadCurrentDocument: mocks.loadCurrentDocument,
  scheduleSave: mocks.scheduleSave,
  flushSave: mocks.flushSave,
}));

vi.mock('./persistence/documents', () => ({
  loadDocumentById: mocks.loadDocumentById,
  createDocument: mocks.createDocument,
  setCurrentDocId: mocks.setCurrentDocId,
  listDocuments: mocks.listDocuments,
  renameDocument: mocks.renameDocument,
  deleteDocument: mocks.deleteDocument,
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** __AIDRAW__ dev bridge（installBridge 在 DEV 下安装；此处只取本文件用到的子集） */
interface AidrawBridge {
  getState: () => EditorState;
  dispatch: (tr: Transaction) => void;
}
function bridge(): AidrawBridge {
  return (window as unknown as { __AIDRAW__: AidrawBridge }).__AIDRAW__;
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('App 受控接线', () => {
  it('启动恢复后渲染编辑器（xdraw-root wrapper），dispatch 一次触发 scheduleSave', async () => {
    const doc = createDoc('Test');
    mocks.loadCurrentDocument.mockResolvedValue({ id: 'main', doc });
    const { container } = render(<App />);

    await screen.findByTestId('doc-name-button'); // 编辑器已挂载
    expect(container.firstElementChild?.className).toContain('xdraw-root');

    act(() => {
      bridge().dispatch({
        steps: [{ kind: 'insertNode', pageId: doc.pages[0].id, node: createNode('rect', 0, 0, 'n1') }],
        label: 't',
      });
    });
    expect(mocks.scheduleSave).toHaveBeenCalledTimes(1);
    const [state] = mocks.scheduleSave.mock.calls[0] as [EditorState];
    expect(state.doc.pages[0].nodeOrder).toContain('n1');
  });

  it('库为空（loadCurrentDocument 返回 null）时新建文档并落库', async () => {
    mocks.loadCurrentDocument.mockResolvedValue(null);
    mocks.createDocument.mockResolvedValue('new-id');
    render(<App />);

    await screen.findByTestId('doc-name-button');
    expect(mocks.createDocument).toHaveBeenCalledTimes(1);
    expect(mocks.setCurrentDocId).toHaveBeenCalledWith('new-id');
  });

  it('存储主题为 dark 时 wrapper 首帧即带 dark class（无一闪）', async () => {
    localStorage.setItem('aidraw-theme', 'dark');
    mocks.loadCurrentDocument.mockResolvedValue({ id: 'main', doc: createDoc('T') });
    const { container } = render(<App />);

    await screen.findByTestId('doc-name-button');
    expect(container.firstElementChild?.className).toContain('dark');
  });

  it('抽屉切换文档：flushSave → loadDocumentById → key 重挂载新文档并关抽屉', async () => {
    const docA = createDoc('A');
    const docB = createDoc('B');
    mocks.loadCurrentDocument.mockResolvedValue({ id: 'a', doc: docA });
    mocks.loadDocumentById.mockResolvedValue(docB);
    mocks.listDocuments.mockResolvedValue([
      { id: 'b', name: 'B', updatedAt: 2 },
      { id: 'a', name: 'A', updatedAt: 1 },
    ]);
    render(<App />);

    fireEvent.click(await screen.findByTestId('doc-name-button')); // 打开抽屉
    fireEvent.click(await screen.findByTestId('doc-item-b'));

    await waitFor(() => expect(screen.queryByTestId('doc-drawer')).toBeNull());
    expect(mocks.flushSave).toHaveBeenCalled();
    expect(mocks.loadDocumentById).toHaveBeenCalledWith('b');
    // key 重挂载后 bridge 指向新 handle，内存已是文档 B
    expect(bridge().getState().doc.name).toBe('B');
  });

  it('切换失败（loadDocumentById 返回 null）：抽屉保持打开 + console.warn', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.loadCurrentDocument.mockResolvedValue({ id: 'a', doc: createDoc('A') });
    mocks.loadDocumentById.mockResolvedValue(null);
    mocks.listDocuments.mockResolvedValue([
      { id: 'bad', name: 'Bad', updatedAt: 2 },
      { id: 'a', name: 'A', updatedAt: 1 },
    ]);
    render(<App />);

    fireEvent.click(await screen.findByTestId('doc-name-button'));
    fireEvent.click(await screen.findByTestId('doc-item-bad'));

    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(screen.queryByTestId('doc-drawer')).not.toBeNull();
    warn.mockRestore();
  });
});
