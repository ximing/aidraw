// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { resolveShortcut, handleKeyDown, handleKeyUp } from './useKeyboard';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';
import type { EditorConfig } from '../editor/context';
import { currentPage } from '../core/state/initial';
import { createNode, createEdge } from '../core/model/factories';
import { readClipboard, resetClipboard } from '../store/clipboard';

let api: EditorStoreApi;
let config: EditorConfig = {};
const onKeyDown = (e: KeyboardEvent) => handleKeyDown(api, e, config);
const onKeyUp = (e: KeyboardEvent) => handleKeyUp(api, e);

const pid = () => api.getState().state.meta.currentPageId;

function reset() {
  api = createEditorStore(); // 每用例新 store 实例（替代原单例复位）
  config = {};
  resetClipboard();
}

function insertTwoNodesOneEdge() {
  const s = api.getState();
  s.dispatch({
    steps: [
      { kind: 'insertNode', pageId: pid(), node: createNode('rect', 0, 0, 'n1') },
      { kind: 'insertNode', pageId: pid(), node: createNode('rect', 100, 0, 'n2') },
      { kind: 'insertEdge', pageId: pid(), edge: createEdge({ nodeId: 'n1', anchor: 'right' }, { nodeId: 'n2', anchor: 'left' }, 'e1') },
    ],
    label: '插入',
  });
}

function press(init: KeyboardEventInit) {
  window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
}

describe('resolveShortcut（纯映射）', () => {
  it('undo/redo', () => {
    expect(resolveShortcut({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false })).toEqual({ type: 'undo' });
    expect(resolveShortcut({ key: 'z', ctrlKey: false, metaKey: true, shiftKey: false })).toEqual({ type: 'undo' });
    expect(resolveShortcut({ key: 'Z', ctrlKey: true, metaKey: false, shiftKey: true })).toEqual({ type: 'redo' });
    expect(resolveShortcut({ key: 'y', ctrlKey: true, metaKey: false, shiftKey: false })).toEqual({ type: 'redo' });
    expect(resolveShortcut({ key: 'z', ctrlKey: false, metaKey: false, shiftKey: false })).toBeNull();
  });

  it('delete/copy/paste/duplicate/selectAll/escape', () => {
    expect(resolveShortcut({ key: 'Delete', ctrlKey: false, metaKey: false, shiftKey: false })).toEqual({ type: 'delete' });
    expect(resolveShortcut({ key: 'Backspace', ctrlKey: false, metaKey: false, shiftKey: false })).toEqual({ type: 'delete' });
    expect(resolveShortcut({ key: 'c', ctrlKey: true, metaKey: false, shiftKey: false })).toEqual({ type: 'copy' });
    expect(resolveShortcut({ key: 'v', ctrlKey: false, metaKey: true, shiftKey: false })).toEqual({ type: 'paste' });
    expect(resolveShortcut({ key: 'd', ctrlKey: true, metaKey: false, shiftKey: false })).toEqual({ type: 'duplicate' });
    expect(resolveShortcut({ key: 'a', ctrlKey: true, metaKey: false, shiftKey: false })).toEqual({ type: 'selectAll' });
    expect(resolveShortcut({ key: 'Escape', ctrlKey: false, metaKey: false, shiftKey: false })).toEqual({ type: 'escape' });
  });

  it('group/ungroup', () => {
    expect(resolveShortcut({ key: 'g', ctrlKey: true, metaKey: false, shiftKey: false })).toEqual({ type: 'group' });
    expect(resolveShortcut({ key: 'G', ctrlKey: false, metaKey: true, shiftKey: false })).toEqual({ type: 'group' });
    expect(resolveShortcut({ key: 'g', ctrlKey: true, metaKey: false, shiftKey: true })).toEqual({ type: 'ungroup' });
    expect(resolveShortcut({ key: 'g', ctrlKey: false, metaKey: false, shiftKey: false })).toBeNull();
  });

  it('? 映射 help（Shift+/ 产生，shiftKey 不影响）；带 mod 不映射', () => {
    expect(resolveShortcut({ key: '?', ctrlKey: false, metaKey: false, shiftKey: true })).toEqual({ type: 'help' });
    expect(resolveShortcut({ key: '?', ctrlKey: false, metaKey: false, shiftKey: false })).toEqual({ type: 'help' });
    expect(resolveShortcut({ key: '?', ctrlKey: true, metaKey: false, shiftKey: true })).toBeNull();
    expect(resolveShortcut({ key: '/', ctrlKey: false, metaKey: false, shiftKey: false })).toBeNull();
  });

  it('Cmd/Ctrl+O 映射 docDrawer；带 Shift 不映射', () => {
    expect(resolveShortcut({ key: 'o', ctrlKey: false, metaKey: true, shiftKey: false })).toEqual({ type: 'docDrawer' });
    expect(resolveShortcut({ key: 'o', ctrlKey: true, metaKey: false, shiftKey: false })).toEqual({ type: 'docDrawer' });
    expect(resolveShortcut({ key: 'O', ctrlKey: false, metaKey: true, shiftKey: false })).toEqual({ type: 'docDrawer' });
    expect(resolveShortcut({ key: 'o', ctrlKey: true, metaKey: false, shiftKey: true })).toBeNull();
    expect(resolveShortcut({ key: 'o', ctrlKey: false, metaKey: false, shiftKey: false })).toBeNull();
  });

  it('方向键微移 ±1，Shift ±10；带修饰键不映射', () => {
    expect(resolveShortcut({ key: 'ArrowLeft', ctrlKey: false, metaKey: false, shiftKey: false })).toEqual({ type: 'nudge', dx: -1, dy: 0 });
    expect(resolveShortcut({ key: 'ArrowRight', ctrlKey: false, metaKey: false, shiftKey: false })).toEqual({ type: 'nudge', dx: 1, dy: 0 });
    expect(resolveShortcut({ key: 'ArrowUp', ctrlKey: false, metaKey: false, shiftKey: true })).toEqual({ type: 'nudge', dx: 0, dy: -10 });
    expect(resolveShortcut({ key: 'ArrowDown', ctrlKey: false, metaKey: false, shiftKey: true })).toEqual({ type: 'nudge', dx: 0, dy: 10 });
    expect(resolveShortcut({ key: 'ArrowLeft', ctrlKey: true, metaKey: false, shiftKey: false })).toBeNull();
  });
});

describe('handleKeyDown', () => {
  beforeEach(() => {
    reset();
    window.addEventListener('keydown', onKeyDown);
  });
  afterEach(() => {
    window.removeEventListener('keydown', onKeyDown);
  });

  it('Ctrl+Z 撤销，Ctrl+Shift+Z 重做', () => {
    insertTwoNodesOneEdge();
    expect(Object.keys(currentPage(api.getState().state).nodes)).toHaveLength(2);
    press({ key: 'z', ctrlKey: true });
    expect(Object.keys(currentPage(api.getState().state).nodes)).toHaveLength(0);
    press({ key: 'Z', ctrlKey: true, shiftKey: true });
    expect(Object.keys(currentPage(api.getState().state).nodes)).toHaveLength(2);
  });

  it('Delete 删除选中节点与边（单条历史）', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: ['e1'] } }], addToHistory: false });
    const pastLen = api.getState().past.length;
    press({ key: 'Delete' });
    const page = currentPage(api.getState().state);
    expect(page.nodes['n1']).toBeUndefined();
    expect(page.edges['e1']).toBeUndefined();
    expect(api.getState().past.length).toBe(pastLen + 1);
    expect(api.getState().past[pastLen]!.label).toBe('删除');
  });

  it('空选区 Delete 不产生历史', () => {
    insertTwoNodesOneEdge();
    const pastLen = api.getState().past.length;
    press({ key: 'Delete' });
    expect(api.getState().past.length).toBe(pastLen);
  });

  it('Ctrl+C 写模块剪贴板；Ctrl+V 粘贴偏移 16 且 selection 指向新节点；再次粘贴偏移 32', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    press({ key: 'c', ctrlKey: true });
    const json = readClipboard();
    expect(json).not.toBeNull();
    expect(JSON.parse(json!).nodes).toHaveLength(1);

    press({ key: 'v', ctrlKey: true });
    let st = api.getState().state;
    let page = currentPage(st);
    expect(Object.keys(page.nodes)).toHaveLength(3);
    expect(st.selection.nodeIds).toHaveLength(1);
    expect(page.nodes[st.selection.nodeIds[0]]!.x).toBe(16);

    press({ key: 'v', ctrlKey: true });
    st = api.getState().state;
    page = currentPage(st);
    expect(Object.keys(page.nodes)).toHaveLength(4);
    expect(page.nodes[st.selection.nodeIds[0]]!.x).toBe(32);
  });

  it('未复制时 Ctrl+V 不产生变化', () => {
    insertTwoNodesOneEdge();
    const pastLen = api.getState().past.length;
    press({ key: 'v', ctrlKey: true });
    expect(api.getState().past.length).toBe(pastLen);
  });

  it('Ctrl+D 立即创建偏移 16 的副本', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n2'], edgeIds: [] } }], addToHistory: false });
    press({ key: 'd', ctrlKey: true });
    const st = api.getState().state;
    const page = currentPage(st);
    expect(Object.keys(page.nodes)).toHaveLength(3);
    const dup = page.nodes[st.selection.nodeIds[0]]!;
    expect(dup.x).toBe(116);
    expect(dup.id).not.toBe('n2');
  });

  it('Ctrl+A 全选当前页节点与边', () => {
    insertTwoNodesOneEdge();
    press({ key: 'a', ctrlKey: true });
    expect(api.getState().state.selection).toEqual({ nodeIds: ['n1', 'n2'], edgeIds: ['e1'] });
  });

  it('Ctrl+A 排除 hidden 节点（v4；边不受节点 hidden 影响仍全选）', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({
      steps: [{ kind: 'updateNode', pageId: pid(), id: 'n2', attrs: { hidden: true } }],
      label: '隐藏',
    });
    press({ key: 'a', ctrlKey: true });
    expect(api.getState().state.selection).toEqual({ nodeIds: ['n1'], edgeIds: ['e1'] });
  });

  it('Escape 清空 selection 并退出文本编辑', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    s.setEditing('n1');
    press({ key: 'Escape' });
    expect(api.getState().state.selection).toEqual({ nodeIds: [], edgeIds: [] });
    expect(api.getState().editingNodeId).toBeNull();
  });

  it('Escape 在 cropping 态退裁剪模式（无历史、选区保留）', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    const pastLen = api.getState().past.length;
    s.setTool({ name: 'cropping', nodeId: 'n1' });
    press({ key: 'Escape' });
    expect(api.getState().tool).toEqual({ name: 'idle' });
    expect(api.getState().past.length).toBe(pastLen); // 模式进出零历史
    expect(api.getState().state.selection.nodeIds).toEqual(['n1']);
  });

  it('Escape 在 connector 态先退连线工具（保留选区），再按一次才清选区', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    s.setTool({ name: 'connector' });
    press({ key: 'Escape' });
    expect(api.getState().tool).toEqual({ name: 'idle' });
    expect(api.getState().state.selection.nodeIds).toEqual(['n1']);
    press({ key: 'Escape' });
    expect(api.getState().state.selection).toEqual({ nodeIds: [], edgeIds: [] });
  });

  it('Escape 在 stylePick 态先取消格式刷（保留选区），再按一次才清选区', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    s.setTool({ name: 'stylePick', style: { fill: '#f00' } });
    press({ key: 'Escape' });
    expect(api.getState().tool).toEqual({ name: 'idle' });
    expect(api.getState().state.selection.nodeIds).toEqual(['n1']);
    press({ key: 'Escape' });
    expect(api.getState().state.selection).toEqual({ nodeIds: [], edgeIds: [] });
  });

  it('方向键微移 1px，Shift+方向键 10px，一次按键一条历史', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } }], addToHistory: false });
    const pastLen = api.getState().past.length;
    press({ key: 'ArrowRight' });
    let page = currentPage(api.getState().state);
    expect(page.nodes['n1']!.x).toBe(1);
    expect(page.nodes['n2']!.x).toBe(101);
    press({ key: 'ArrowDown', shiftKey: true });
    page = currentPage(api.getState().state);
    expect(page.nodes['n1']!.y).toBe(10);
    expect(api.getState().past.length).toBe(pastLen + 2);
    expect(api.getState().past[pastLen]!.label).toBe('微移');
  });

  it('Ctrl+G 给选中节点统一新 groupId（单条历史，可撤销）', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } }], addToHistory: false });
    const pastLen = api.getState().past.length;
    press({ key: 'g', ctrlKey: true });
    const page = currentPage(api.getState().state);
    const g1 = page.nodes['n1']!.groupId;
    const g2 = page.nodes['n2']!.groupId;
    expect(g1).not.toBeNull();
    expect(g1).toBe(g2);
    expect(api.getState().past.length).toBe(pastLen + 1);
    expect(api.getState().past[pastLen]!.label).toBe('组合');
    press({ key: 'z', ctrlKey: true });
    const page2 = currentPage(api.getState().state);
    expect(page2.nodes['n1']!.groupId).toBeNull();
    expect(page2.nodes['n2']!.groupId).toBeNull();
  });

  it('选中不足 2 个节点时 Ctrl+G 不产生历史', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    const pastLen = api.getState().past.length;
    press({ key: 'g', ctrlKey: true });
    expect(api.getState().past.length).toBe(pastLen);
    expect(currentPage(api.getState().state).nodes['n1']!.groupId).toBeNull();
  });

  it('Ctrl+Shift+G 将选中节点的 groupId 置 null（单条历史）', () => {
    const s0 = api.getState();
    s0.dispatch({
      steps: [
        { kind: 'insertNode', pageId: pid(), node: { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' } },
        { kind: 'insertNode', pageId: pid(), node: { ...createNode('rect', 100, 0, 'n2'), groupId: 'g' } },
        { kind: 'insertNode', pageId: pid(), node: createNode('rect', 200, 0, 'n3') },
      ],
      label: '插入',
    });
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2', 'n3'], edgeIds: [] } }], addToHistory: false });
    const pastLen = api.getState().past.length;
    press({ key: 'G', ctrlKey: true, shiftKey: true });
    const page = currentPage(api.getState().state);
    expect(page.nodes['n1']!.groupId).toBeNull();
    expect(page.nodes['n2']!.groupId).toBeNull();
    expect(page.nodes['n3']!.groupId).toBeNull();
    expect(api.getState().past.length).toBe(pastLen + 1);
    expect(api.getState().past[pastLen]!.label).toBe('取消组合');
  });

  it('选中节点均无 groupId 时 Ctrl+Shift+G 不产生历史', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } }], addToHistory: false });
    const pastLen = api.getState().past.length;
    press({ key: 'G', ctrlKey: true, shiftKey: true });
    expect(api.getState().past.length).toBe(pastLen);
  });

  it('? 切换 helpOpen 开关', () => {
    api.setState({ helpOpen: false });
    press({ key: '?', shiftKey: true });
    expect(api.getState().helpOpen).toBe(true);
    press({ key: '?', shiftKey: true });
    expect(api.getState().helpOpen).toBe(false);
  });

  it('帮助/面板互斥：Cmd+K 开面板即关速查，? 开速查即关面板', () => {
    api.setState({ helpOpen: true, paletteOpen: false });
    press({ key: 'k', metaKey: true });
    expect(api.getState().paletteOpen).toBe(true);
    expect(api.getState().helpOpen).toBe(false);
    press({ key: '?', shiftKey: true });
    expect(api.getState().helpOpen).toBe(true);
    expect(api.getState().paletteOpen).toBe(false);
  });

  it('Cmd+O 经 config.onOpenDocuments 打开文档列表；无回调则 no-op 且不拦截浏览器默认行为', () => {
    const onOpenDocuments = vi.fn();
    config = { onOpenDocuments };
    press({ key: 'o', metaKey: true });
    expect(onOpenDocuments).toHaveBeenCalledTimes(1);
    press({ key: 'o', metaKey: true });
    expect(onOpenDocuments).toHaveBeenCalledTimes(2);
    config = {};
    // 无回调不抛错、不 preventDefault（放行浏览器「打开文件」对话框）
    const e = new KeyboardEvent('keydown', { key: 'o', metaKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    expect(onOpenDocuments).toHaveBeenCalledTimes(2);
    expect(e.defaultPrevented).toBe(false);
  });

  it('速查浮层打开时 Esc 只关浮层，不清选区', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    api.setState({ helpOpen: true });
    press({ key: 'Escape' });
    expect(api.getState().helpOpen).toBe(false);
    expect(api.getState().state.selection.nodeIds).toEqual(['n1']);
    press({ key: 'Escape' });
    expect(api.getState().state.selection.nodeIds).toEqual([]);
  });

  it('目标是 input/textarea/contentEditable 时快捷键不触发', () => {
    insertTwoNodesOneEdge();
    const s = api.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    expect(currentPage(api.getState().state).nodes['n1']).toBeDefined();
    input.remove();
  });
});

describe('Space 抓手开关', () => {
  beforeEach(() => {
    reset();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  });
  afterEach(() => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  });

  const spaceDown = (init: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true, ...init }));
  const spaceUp = () =>
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));

  it('Space 按下置 spaceDown，抬起复位', () => {
    expect(api.getState().spaceDown).toBe(false);
    spaceDown();
    expect(api.getState().spaceDown).toBe(true);
    spaceUp();
    expect(api.getState().spaceDown).toBe(false);
  });

  it('按住 Space 的重复 keydown 幂等且都 preventDefault', () => {
    expect(spaceDown({ repeat: true })).toBe(false); // dispatchEvent 返回 false = 已取消默认行为
    expect(api.getState().spaceDown).toBe(true);
    expect(spaceDown({ repeat: true })).toBe(false);
    expect(api.getState().spaceDown).toBe(true);
    spaceUp();
  });

  it('Space keydown 在非输入目标上 preventDefault（阻断页面滚动）', () => {
    expect(spaceDown()).toBe(false);
    spaceUp();
  });

  it('焦点在 input 时 Space 不触发抓手也不 preventDefault', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    const notCanceled = input.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }),
    );
    expect(notCanceled).toBe(true);
    expect(api.getState().spaceDown).toBe(false);
    input.remove();
  });

  it('焦点在 contentEditable 时 Space 不触发抓手', () => {
    const div = document.createElement('div');
    div.contentEditable = 'true';
    document.body.appendChild(div);
    div.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
    expect(api.getState().spaceDown).toBe(false);
    div.remove();
  });

  it('带修饰键的 Space（Ctrl/Cmd/Alt）豁免：不置 spaceDown 也不 preventDefault', () => {
    expect(spaceDown({ ctrlKey: true })).toBe(true); // 返回 true = 未取消默认行为
    expect(api.getState().spaceDown).toBe(false);
    expect(spaceDown({ metaKey: true })).toBe(true);
    expect(api.getState().spaceDown).toBe(false);
    expect(spaceDown({ altKey: true })).toBe(true);
    expect(api.getState().spaceDown).toBe(false);
  });

  it('速查浮层打开时 Space 短路：不置 spaceDown', () => {
    api.setState({ helpOpen: true });
    spaceDown();
    expect(api.getState().spaceDown).toBe(false);
    api.setState({ helpOpen: false });
    spaceDown();
    expect(api.getState().spaceDown).toBe(true);
    spaceUp();
  });
});

describe('锁定节点键盘守卫', () => {
  beforeEach(() => {
    reset();
    window.addEventListener('keydown', onKeyDown);
  });
  afterEach(() => {
    window.removeEventListener('keydown', onKeyDown);
  });

  function insertLockedPair() {
    const s = api.getState();
    s.dispatch({
      steps: [
        { kind: 'insertNode', pageId: pid(), node: { ...createNode('rect', 0, 0, 'n1'), locked: true } },
        { kind: 'insertNode', pageId: pid(), node: createNode('rect', 100, 0, 'n2') },
        { kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } },
      ],
      label: '插入',
    });
  }

  it('Delete 只删未锁节点（锁定节点保留）', () => {
    insertLockedPair();
    press({ key: 'Delete' });
    const page = currentPage(api.getState().state);
    expect(page.nodes['n1']).toBeDefined();
    expect(page.nodes['n2']).toBeUndefined();
  });

  it('全部锁定时 Delete 不产生历史', () => {
    const s = api.getState();
    s.dispatch({
      steps: [
        { kind: 'insertNode', pageId: pid(), node: { ...createNode('rect', 0, 0, 'n1'), locked: true } },
        { kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } },
      ],
      label: '插入',
    });
    const pastLen = api.getState().past.length;
    press({ key: 'Delete' });
    expect(api.getState().past.length).toBe(pastLen);
    expect(currentPage(api.getState().state).nodes['n1']).toBeDefined();
  });

  it('方向键微移跳过锁定节点', () => {
    insertLockedPair();
    press({ key: 'ArrowRight' });
    const page = currentPage(api.getState().state);
    expect(page.nodes['n1']!.x).toBe(0);
    expect(page.nodes['n2']!.x).toBe(101);
  });

  it('Ctrl+G 过滤锁定节点：剩余不足 2 个时不产生历史', () => {
    insertLockedPair();
    const pastLen = api.getState().past.length;
    press({ key: 'g', ctrlKey: true });
    const page = currentPage(api.getState().state);
    expect(page.nodes['n1']!.groupId).toBeNull();
    expect(page.nodes['n2']!.groupId).toBeNull();
    expect(api.getState().past.length).toBe(pastLen);
  });
});
