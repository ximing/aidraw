// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resolveShortcut, handleKeyDown, handleKeyUp } from './useKeyboard';
import { useEditorStore } from '../store/editorStore';
import { createInitialState, currentPage } from '../core/state/initial';
import { createNode, createEdge } from '../core/model/factories';
import { readClipboard, resetClipboard } from '../store/clipboard';

const pid = () => useEditorStore.getState().state.meta.currentPageId;

function reset() {
  useEditorStore.setState({
    state: createInitialState(),
    past: [],
    future: [],
    transient: null,
    editingNodeId: null,
  });
  resetClipboard();
}

function insertTwoNodesOneEdge() {
  const s = useEditorStore.getState();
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
    window.addEventListener('keydown', handleKeyDown);
  });
  afterEach(() => {
    window.removeEventListener('keydown', handleKeyDown);
  });

  it('Ctrl+Z 撤销，Ctrl+Shift+Z 重做', () => {
    insertTwoNodesOneEdge();
    expect(Object.keys(currentPage(useEditorStore.getState().state).nodes)).toHaveLength(2);
    press({ key: 'z', ctrlKey: true });
    expect(Object.keys(currentPage(useEditorStore.getState().state).nodes)).toHaveLength(0);
    press({ key: 'Z', ctrlKey: true, shiftKey: true });
    expect(Object.keys(currentPage(useEditorStore.getState().state).nodes)).toHaveLength(2);
  });

  it('Delete 删除选中节点与边（单条历史）', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: ['e1'] } }], addToHistory: false });
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'Delete' });
    const page = currentPage(useEditorStore.getState().state);
    expect(page.nodes['n1']).toBeUndefined();
    expect(page.edges['e1']).toBeUndefined();
    expect(useEditorStore.getState().past.length).toBe(pastLen + 1);
    expect(useEditorStore.getState().past[pastLen]!.label).toBe('删除');
  });

  it('空选区 Delete 不产生历史', () => {
    insertTwoNodesOneEdge();
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'Delete' });
    expect(useEditorStore.getState().past.length).toBe(pastLen);
  });

  it('Ctrl+C 写模块剪贴板；Ctrl+V 粘贴偏移 16 且 selection 指向新节点；再次粘贴偏移 32', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    press({ key: 'c', ctrlKey: true });
    const json = readClipboard();
    expect(json).not.toBeNull();
    expect(JSON.parse(json!).nodes).toHaveLength(1);

    press({ key: 'v', ctrlKey: true });
    let st = useEditorStore.getState().state;
    let page = currentPage(st);
    expect(Object.keys(page.nodes)).toHaveLength(3);
    expect(st.selection.nodeIds).toHaveLength(1);
    expect(page.nodes[st.selection.nodeIds[0]]!.x).toBe(16);

    press({ key: 'v', ctrlKey: true });
    st = useEditorStore.getState().state;
    page = currentPage(st);
    expect(Object.keys(page.nodes)).toHaveLength(4);
    expect(page.nodes[st.selection.nodeIds[0]]!.x).toBe(32);
  });

  it('未复制时 Ctrl+V 不产生变化', () => {
    insertTwoNodesOneEdge();
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'v', ctrlKey: true });
    expect(useEditorStore.getState().past.length).toBe(pastLen);
  });

  it('Ctrl+D 立即创建偏移 16 的副本', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n2'], edgeIds: [] } }], addToHistory: false });
    press({ key: 'd', ctrlKey: true });
    const st = useEditorStore.getState().state;
    const page = currentPage(st);
    expect(Object.keys(page.nodes)).toHaveLength(3);
    const dup = page.nodes[st.selection.nodeIds[0]]!;
    expect(dup.x).toBe(116);
    expect(dup.id).not.toBe('n2');
  });

  it('Ctrl+A 全选当前页节点与边', () => {
    insertTwoNodesOneEdge();
    press({ key: 'a', ctrlKey: true });
    expect(useEditorStore.getState().state.selection).toEqual({ nodeIds: ['n1', 'n2'], edgeIds: ['e1'] });
  });

  it('Escape 清空 selection 并退出文本编辑', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    s.setEditing('n1');
    press({ key: 'Escape' });
    expect(useEditorStore.getState().state.selection).toEqual({ nodeIds: [], edgeIds: [] });
    expect(useEditorStore.getState().editingNodeId).toBeNull();
  });

  it('Escape 在 stylePick 态先取消格式刷（保留选区），再按一次才清选区', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    s.setTool({ name: 'stylePick', style: { fill: '#f00' } });
    press({ key: 'Escape' });
    expect(useEditorStore.getState().tool).toEqual({ name: 'idle' });
    expect(useEditorStore.getState().state.selection.nodeIds).toEqual(['n1']);
    press({ key: 'Escape' });
    expect(useEditorStore.getState().state.selection).toEqual({ nodeIds: [], edgeIds: [] });
  });

  it('方向键微移 1px，Shift+方向键 10px，一次按键一条历史', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } }], addToHistory: false });
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'ArrowRight' });
    let page = currentPage(useEditorStore.getState().state);
    expect(page.nodes['n1']!.x).toBe(1);
    expect(page.nodes['n2']!.x).toBe(101);
    press({ key: 'ArrowDown', shiftKey: true });
    page = currentPage(useEditorStore.getState().state);
    expect(page.nodes['n1']!.y).toBe(10);
    expect(useEditorStore.getState().past.length).toBe(pastLen + 2);
    expect(useEditorStore.getState().past[pastLen]!.label).toBe('微移');
  });

  it('Ctrl+G 给选中节点统一新 groupId（单条历史，可撤销）', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } }], addToHistory: false });
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'g', ctrlKey: true });
    const page = currentPage(useEditorStore.getState().state);
    const g1 = page.nodes['n1']!.groupId;
    const g2 = page.nodes['n2']!.groupId;
    expect(g1).not.toBeNull();
    expect(g1).toBe(g2);
    expect(useEditorStore.getState().past.length).toBe(pastLen + 1);
    expect(useEditorStore.getState().past[pastLen]!.label).toBe('组合');
    press({ key: 'z', ctrlKey: true });
    const page2 = currentPage(useEditorStore.getState().state);
    expect(page2.nodes['n1']!.groupId).toBeNull();
    expect(page2.nodes['n2']!.groupId).toBeNull();
  });

  it('选中不足 2 个节点时 Ctrl+G 不产生历史', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'g', ctrlKey: true });
    expect(useEditorStore.getState().past.length).toBe(pastLen);
    expect(currentPage(useEditorStore.getState().state).nodes['n1']!.groupId).toBeNull();
  });

  it('Ctrl+Shift+G 将选中节点的 groupId 置 null（单条历史）', () => {
    const s0 = useEditorStore.getState();
    s0.dispatch({
      steps: [
        { kind: 'insertNode', pageId: pid(), node: { ...createNode('rect', 0, 0, 'n1'), groupId: 'g' } },
        { kind: 'insertNode', pageId: pid(), node: { ...createNode('rect', 100, 0, 'n2'), groupId: 'g' } },
        { kind: 'insertNode', pageId: pid(), node: createNode('rect', 200, 0, 'n3') },
      ],
      label: '插入',
    });
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2', 'n3'], edgeIds: [] } }], addToHistory: false });
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'G', ctrlKey: true, shiftKey: true });
    const page = currentPage(useEditorStore.getState().state);
    expect(page.nodes['n1']!.groupId).toBeNull();
    expect(page.nodes['n2']!.groupId).toBeNull();
    expect(page.nodes['n3']!.groupId).toBeNull();
    expect(useEditorStore.getState().past.length).toBe(pastLen + 1);
    expect(useEditorStore.getState().past[pastLen]!.label).toBe('取消组合');
  });

  it('选中节点均无 groupId 时 Ctrl+Shift+G 不产生历史', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1', 'n2'], edgeIds: [] } }], addToHistory: false });
    const pastLen = useEditorStore.getState().past.length;
    press({ key: 'G', ctrlKey: true, shiftKey: true });
    expect(useEditorStore.getState().past.length).toBe(pastLen);
  });

  it('? 切换 helpOpen 开关', () => {
    useEditorStore.setState({ helpOpen: false });
    press({ key: '?', shiftKey: true });
    expect(useEditorStore.getState().helpOpen).toBe(true);
    press({ key: '?', shiftKey: true });
    expect(useEditorStore.getState().helpOpen).toBe(false);
  });

  it('帮助/面板互斥：Cmd+K 开面板即关速查，? 开速查即关面板', () => {
    useEditorStore.setState({ helpOpen: true, paletteOpen: false });
    press({ key: 'k', metaKey: true });
    expect(useEditorStore.getState().paletteOpen).toBe(true);
    expect(useEditorStore.getState().helpOpen).toBe(false);
    press({ key: '?', shiftKey: true });
    expect(useEditorStore.getState().helpOpen).toBe(true);
    expect(useEditorStore.getState().paletteOpen).toBe(false);
  });

  it('Cmd+O 切换 drawerOpen 开关', () => {
    useEditorStore.setState({ drawerOpen: false });
    press({ key: 'o', metaKey: true });
    expect(useEditorStore.getState().drawerOpen).toBe(true);
    press({ key: 'o', metaKey: true });
    expect(useEditorStore.getState().drawerOpen).toBe(false);
  });

  it('速查浮层打开时 Esc 只关浮层，不清选区', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    useEditorStore.setState({ helpOpen: true });
    press({ key: 'Escape' });
    expect(useEditorStore.getState().helpOpen).toBe(false);
    expect(useEditorStore.getState().state.selection.nodeIds).toEqual(['n1']);
    press({ key: 'Escape' });
    expect(useEditorStore.getState().state.selection.nodeIds).toEqual([]);
  });

  it('目标是 input/textarea/contentEditable 时快捷键不触发', () => {
    insertTwoNodesOneEdge();
    const s = useEditorStore.getState();
    s.dispatch({ steps: [{ kind: 'setSelection', selection: { nodeIds: ['n1'], edgeIds: [] } }], addToHistory: false });
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    expect(currentPage(useEditorStore.getState().state).nodes['n1']).toBeDefined();
    input.remove();
  });
});

describe('Space 抓手开关', () => {
  beforeEach(() => {
    reset();
    useEditorStore.setState({ spaceDown: false });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
  });
  afterEach(() => {
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
  });

  const spaceDown = (init: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true, ...init }));
  const spaceUp = () =>
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));

  it('Space 按下置 spaceDown，抬起复位', () => {
    expect(useEditorStore.getState().spaceDown).toBe(false);
    spaceDown();
    expect(useEditorStore.getState().spaceDown).toBe(true);
    spaceUp();
    expect(useEditorStore.getState().spaceDown).toBe(false);
  });

  it('按住 Space 的重复 keydown 幂等且都 preventDefault', () => {
    expect(spaceDown({ repeat: true })).toBe(false); // dispatchEvent 返回 false = 已取消默认行为
    expect(useEditorStore.getState().spaceDown).toBe(true);
    expect(spaceDown({ repeat: true })).toBe(false);
    expect(useEditorStore.getState().spaceDown).toBe(true);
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
    expect(useEditorStore.getState().spaceDown).toBe(false);
    input.remove();
  });

  it('焦点在 contentEditable 时 Space 不触发抓手', () => {
    const div = document.createElement('div');
    div.contentEditable = 'true';
    document.body.appendChild(div);
    div.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
    expect(useEditorStore.getState().spaceDown).toBe(false);
    div.remove();
  });

  it('带修饰键的 Space（Ctrl/Cmd/Alt）豁免：不置 spaceDown 也不 preventDefault', () => {
    expect(spaceDown({ ctrlKey: true })).toBe(true); // 返回 true = 未取消默认行为
    expect(useEditorStore.getState().spaceDown).toBe(false);
    expect(spaceDown({ metaKey: true })).toBe(true);
    expect(useEditorStore.getState().spaceDown).toBe(false);
    expect(spaceDown({ altKey: true })).toBe(true);
    expect(useEditorStore.getState().spaceDown).toBe(false);
  });

  it('速查浮层打开时 Space 短路：不置 spaceDown', () => {
    useEditorStore.setState({ helpOpen: true });
    spaceDown();
    expect(useEditorStore.getState().spaceDown).toBe(false);
    useEditorStore.setState({ helpOpen: false });
    spaceDown();
    expect(useEditorStore.getState().spaceDown).toBe(true);
    spaceUp();
  });
});
