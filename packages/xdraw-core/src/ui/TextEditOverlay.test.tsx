// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TextEditOverlay } from './TextEditOverlay';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';
import { EditorProvider } from '../editor/context';
import { createEdge, createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState, TextRange } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

function seedState(text: string): EditorState {
  const page = createPage('P1', pid);
  const n = { ...createNode('rect', 0, 0, 'n1'), text };
  page.nodes[n.id] = n;
  page.nodeOrder.push(n.id);
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection: { nodeIds: [], edgeIds: [] }, meta: { currentPageId: pid } };
}

function enterEditing(text: string) {
  store.setState({
    state: seedState(text),
    past: [],
    future: [],
    transient: null,
    editingNodeId: 'n1',
    editingEdgeId: null,
  });
}

function enterEditingWithStyles(text: string, textStyles: TextRange[]) {
  const st = seedState(text);
  st.doc.pages[0].nodes['n1'].textStyles = textStyles;
  store.setState({
    state: st,
    past: [],
    future: [],
    transient: null,
    editingNodeId: 'n1',
    editingEdgeId: null,
  });
}

function seedEdgeState(label: string): EditorState {
  const page = createPage('P1', pid);
  const a = createNode('rect', 0, 0, 'a');
  const b = createNode('rect', 300, 0, 'b');
  page.nodes = { a, b };
  page.nodeOrder = ['a', 'b'];
  const e = createEdge({ nodeId: 'a', anchor: 'right' }, { nodeId: 'b', anchor: 'left' }, 'e1');
  e.label = label;
  page.edges = { e1: e };
  page.edgeOrder = ['e1'];
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection: { nodeIds: [], edgeIds: ['e1'] }, meta: { currentPageId: pid } };
}

function enterEdgeEditing(label: string) {
  store.setState({
    state: seedEdgeState(label),
    past: [],
    future: [],
    transient: null,
    editingNodeId: null,
    editingEdgeId: 'e1',
  });
}

let container: HTMLDivElement;
let root: Root;
let store: EditorStoreApi;

// createRoot + StrictMode 直渲（复刻 main.tsx dev 环境），Provider 手动包裹；store 每用例新实例
beforeEach(() => {
  store = createEditorStore();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** 以 StrictMode 包裹渲染（复刻 main.tsx 的 dev 环境） */
function renderStrict() {
  act(() => {
    root.render(
      <EditorProvider value={{ store, config: {}, theme: 'light', portalContainer: null }}>
        <StrictMode>
          <TextEditOverlay />
        </StrictMode>
      </EditorProvider>,
    );
  });
}

function typeText(ta: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(ta, value);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function pointerDownOutside() {
  act(() => {
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  });
}

describe('TextEditOverlay（StrictMode）', () => {
  it('进入编辑态：浮层保持打开，不产假历史、不污染文本', () => {
    enterEditing('');
    renderStrict();
    expect(container.querySelector('textarea')).not.toBeNull();
    expect(store.getState().editingNodeId).toBe('n1');
    expect(store.getState().past).toHaveLength(0);
    expect(store.getState().state.doc.pages[0].nodes['n1'].text).toBe('');
  });

  it('修改文本后点击外部（window 捕获 pointerdown）→ 提交并退出', () => {
    enterEditing('');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, 'Hello\nWorld');
    pointerDownOutside();
    const s = store.getState();
    expect(s.editingNodeId).toBeNull();
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('Hello\nWorld');
    expect(s.past).toHaveLength(1);
    expect(s.past[0].label).toBe('编辑文本');
  });

  it('未修改文本时退出 → 只关闭浮层，不 dispatch（无空历史）', () => {
    enterEditing('已有文本');
    renderStrict();
    pointerDownOutside();
    const s = store.getState();
    expect(s.editingNodeId).toBeNull();
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('已有文本');
    expect(s.past).toHaveLength(0);
  });

  it('Escape → 取消：不 dispatch，文本不变', () => {
    enterEditing('原样');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, '改动');
    act(() => {
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    const s = store.getState();
    expect(s.editingNodeId).toBeNull();
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('原样');
    expect(s.past).toHaveLength(0);
  });

  it('Enter（无 shift）→ 提交；shift+Enter 换行不提交', () => {
    enterEditing('');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, 'A');
    act(() => {
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
    });
    expect(store.getState().editingNodeId).toBe('n1');
    act(() => {
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const s = store.getState();
    expect(s.editingNodeId).toBeNull();
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('A');
    expect(s.past).toHaveLength(1);
  });

  it('IME 组合中（isComposing）的 Enter → 不提交、不退出编辑', () => {
    enterEditing('');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, '拼音');
    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    Object.defineProperty(ev, 'isComposing', { value: true });
    act(() => {
      ta.dispatchEvent(ev);
    });
    const s = store.getState();
    expect(s.editingNodeId).toBe('n1');
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('');
    expect(s.past).toHaveLength(0);
  });

  it('右键点击外部（button !== 0）→ 不提交，保持编辑', () => {
    enterEditing('原文');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, '改动');
    act(() => {
      document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 2 }));
    });
    const s = store.getState();
    expect(s.editingNodeId).toBe('n1');
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('原文');
    expect(s.past).toHaveLength(0);
  });
});

describe('TextEditOverlay 边标签（StrictMode）', () => {
  it('进入边编辑态：浮层打开，草稿为当前标签', () => {
    enterEdgeEditing('旧标签');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    expect(ta).not.toBeNull();
    expect(ta.value).toBe('旧标签');
    expect(store.getState().editingEdgeId).toBe('e1');
    expect(store.getState().past).toHaveLength(0);
  });

  it('Enter 提交 → dispatch updateEdge，历史标签「编辑标签」', () => {
    enterEdgeEditing('');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, '新标签');
    act(() => {
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const s = store.getState();
    expect(s.editingEdgeId).toBeNull();
    expect(s.state.doc.pages[0].edges['e1'].label).toBe('新标签');
    expect(s.past).toHaveLength(1);
    expect(s.past[0].label).toBe('编辑标签');
  });

  it('Escape 取消 → 标签不变、无历史', () => {
    enterEdgeEditing('原样');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, '改动');
    act(() => {
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    const s = store.getState();
    expect(s.editingEdgeId).toBeNull();
    expect(s.state.doc.pages[0].edges['e1'].label).toBe('原样');
    expect(s.past).toHaveLength(0);
  });

  it('未修改点击外部 → 只关闭浮层，不 dispatch（无空历史）', () => {
    enterEdgeEditing('已有');
    renderStrict();
    pointerDownOutside();
    const s = store.getState();
    expect(s.editingEdgeId).toBeNull();
    expect(s.state.doc.pages[0].edges['e1'].label).toBe('已有');
    expect(s.past).toHaveLength(0);
  });
});

describe('StyleToolbar（StrictMode）', () => {
  function selectRange(ta: HTMLTextAreaElement, s: number, e: number) {
    act(() => {
      ta.setSelectionRange(s, e);
      // happy-dom 不模拟 React onSelect 依赖的 selectionchange，以 keyup 触发选区同步
      ta.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
  }

  function toolbar(): HTMLElement | null {
    return container.querySelector('[data-style-toolbar]');
  }

  function toolbarButton(title: string): HTMLButtonElement {
    const btn = toolbar()?.querySelector(`button[title="${title}"]`);
    if (!btn) throw new Error(`button ${title} not found`);
    return btn as HTMLButtonElement;
  }

  function clickButton(btn: HTMLButtonElement) {
    act(() => {
      btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  it('进入编辑即全选，非空文本直接弹出样式工具条', () => {
    enterEditing('hello');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    expect(ta.selectionStart).toBe(0);
    expect(ta.selectionEnd).toBe(5);
    expect(toolbar()).not.toBeNull();
  });

  it('有选区时工具条出现；折叠选区后消失', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    expect(toolbar()).not.toBeNull();
    selectRange(ta, 2, 2);
    expect(toolbar()).toBeNull();
  });

  it('点击 B → dispatch textStyles（label 文字样式），编辑态保持', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    clickButton(toolbarButton('加粗'));
    const s = store.getState();
    expect(s.editingNodeId).toBe('n1'); // 不关闭编辑态
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([{ start: 0, end: 5, bold: true }]);
    expect(s.past).toHaveLength(1);
    expect(s.past[0].label).toBe('文字样式');
  });

  it('选区全 bold 时再点 B → toggle off，textStyles 清空', () => {
    enterEditingWithStyles('hello', [{ start: 0, end: 5, bold: true }]);
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    clickButton(toolbarButton('加粗'));
    const s = store.getState();
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([]);
    expect(s.past).toHaveLength(1);
  });

  it('点击 I → 斜体 range；字号输入合法值即时生效', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 6, 11);
    clickButton(toolbarButton('斜体'));
    expect(store.getState().state.doc.pages[0].nodes['n1'].textStyles).toEqual([
      { start: 6, end: 11, italic: true },
    ]);
    const input = toolbar()!.querySelector('[data-testid="style-fontsize"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(input, '20');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(store.getState().state.doc.pages[0].nodes['n1'].textStyles).toEqual([
      { start: 6, end: 11, italic: true, fontSize: 20 },
    ]);
    expect(store.getState().past).toHaveLength(2);
  });

  it('对齐按钮 → dispatch textAlign', () => {
    enterEditing('hello');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    clickButton(toolbarButton('左对齐'));
    const s = store.getState();
    expect(s.state.doc.pages[0].nodes['n1'].textAlign).toBe('left');
    expect(s.past[0].label).toBe('文字样式');
  });

  it('draft 未提交时点 B → 文本随同事务提交，样式落在新文本坐标', () => {
    enterEditing('hello');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, 'Xhello');
    selectRange(ta, 1, 4);
    clickButton(toolbarButton('加粗'));
    const s = store.getState();
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('Xhello');
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([{ start: 1, end: 4, bold: true }]);
    expect(s.past).toHaveLength(1);
    // 关闭浮层时 draft === node.text → 不再产生「编辑文本」历史
    pointerDownOutside();
    expect(store.getState().past).toHaveLength(1);
  });

  it('提交文本变化 → textStyles 随编辑平移', () => {
    enterEditingWithStyles('hello', [{ start: 1, end: 4, bold: true }]);
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, 'Xhello'); // 头部插入 1 字符
    pointerDownOutside();
    const s = store.getState();
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('Xhello');
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([{ start: 2, end: 5, bold: true }]);
    expect(s.past).toHaveLength(1);
    expect(s.past[0].label).toBe('编辑文本');
  });

  it('删除覆盖 style range 的文本 → 提交后 range 收缩/移除', () => {
    enterEditingWithStyles('hello world', [{ start: 1, end: 4, bold: true }]);
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, 'ho'); // 删掉 [1,10)
    pointerDownOutside();
    const s = store.getState();
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([]);
  });

  it('工具条上 pointerdown → 不提交、不关闭编辑态', () => {
    enterEditing('hello');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, 'hello!');
    selectRange(ta, 0, 5);
    act(() => {
      toolbar()!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    });
    const s = store.getState();
    expect(s.editingNodeId).toBe('n1');
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('hello');
    expect(s.past).toHaveLength(0);
  });

  function fontSizeInput(): HTMLInputElement {
    const input = toolbar()?.querySelector('[data-testid="style-fontsize"]');
    if (!input) throw new Error('fontsize input not found');
    return input as HTMLInputElement;
  }

  function typeFontSize(v: string) {
    const input = fontSizeInput();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(input, v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function blurFontSize() {
    act(() => {
      fontSizeInput().dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
  }

  function enterFontSize() {
    act(() => {
      fontSizeInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
  }

  function focusFontSize() {
    act(() => {
      fontSizeInput().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    });
  }

  function escapeFontSize() {
    act(() => {
      fontSizeInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
  }

  it('字号：输入后 Escape → 完整取消，textStyles 回滚到改前（乐观+回滚两条历史）', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    focusFontSize(); // 快照 text 与 textStyles
    typeFontSize('32'); // onChange 乐观提交
    expect(store.getState().state.doc.pages[0].nodes['n1'].textStyles).toEqual([
      { start: 0, end: 5, fontSize: 32 },
    ]);
    expect(store.getState().past).toHaveLength(1);
    escapeFontSize();
    const s = store.getState();
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([]);
    expect(s.past).toHaveLength(2);
    expect(s.past[1].label).toBe('文字样式');
  });

  it('字号：聚焦后未改动直接 Escape → 不 dispatch（无多余历史）', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    focusFontSize();
    escapeFontSize();
    const s = store.getState();
    expect(s.past).toHaveLength(0);
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([]);
  });

  it('字号：输入合法值后 input blur → 恒等提交被跳过，只有 1 条历史', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    typeFontSize('20'); // onChange 乐观 dispatch #1
    expect(store.getState().past).toHaveLength(1);
    blurFontSize(); // 修复前：commitFontSize 无条件再 dispatch 一条恒等垃圾条目
    const s = store.getState();
    expect(s.past).toHaveLength(1);
    expect(s.past[0].label).toBe('文字样式');
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([
      { start: 0, end: 5, fontSize: 20 },
    ]);
  });

  it('字号：输入后 Enter（含紧随 blur）→ 只有 1 条历史', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    typeFontSize('20');
    enterFontSize(); // 修复前：commitFontSize dispatch #2 + blur() 触发 onBlur 再 dispatch #3
    blurFontSize(); // happy-dom 不保证 blur() 触发 focusout，显式补一次（应为 no-op）
    const s = store.getState();
    expect(s.past).toHaveLength(1);
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([
      { start: 0, end: 5, fontSize: 20 },
    ]);
  });

  it('字号：输入值与当前字号相同 → blur 后零历史', () => {
    enterEditing('hello'); // createNode 默认 fontSize 14
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    typeFontSize('14'); // 与当前值恒等：onChange 即应跳过
    blurFontSize();
    const s = store.getState();
    expect(s.past).toHaveLength(0);
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([]);
  });

  it('字号：选区 A 设 20 后，选区 B 再设 20 仍生效（已提交值守卫随选区重置）', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    typeFontSize('20');
    expect(store.getState().past).toHaveLength(1);
    selectRange(ta, 6, 11); // 工具条按选区 key 重挂载，committedFs 重置
    typeFontSize('20');
    const s = store.getState();
    expect(s.past).toHaveLength(2);
    expect(s.state.doc.pages[0].nodes['n1'].textStyles).toEqual([
      { start: 0, end: 5, fontSize: 20 },
      { start: 6, end: 11, fontSize: 20 },
    ]);
  });

  it('样式变更新可 undo（单条历史还原 textStyles）', () => {
    enterEditing('hello world');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    selectRange(ta, 0, 5);
    clickButton(toolbarButton('加粗'));
    expect(store.getState().state.doc.pages[0].nodes['n1'].textStyles).toEqual([
      { start: 0, end: 5, bold: true },
    ]);
    act(() => store.getState().undo());
    expect(store.getState().state.doc.pages[0].nodes['n1'].textStyles).toEqual([]);
  });
});
