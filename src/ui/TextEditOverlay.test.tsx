// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TextEditOverlay } from './TextEditOverlay';
import { useEditorStore } from '../store/editorStore';
import { createEdge, createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState } from '../core/model/types';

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
  useEditorStore.setState({
    state: seedState(text),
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
  useEditorStore.setState({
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

beforeEach(() => {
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
      <StrictMode>
        <TextEditOverlay />
      </StrictMode>,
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
    expect(useEditorStore.getState().editingNodeId).toBe('n1');
    expect(useEditorStore.getState().past).toHaveLength(0);
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1'].text).toBe('');
  });

  it('修改文本后点击外部（window 捕获 pointerdown）→ 提交并退出', () => {
    enterEditing('');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, 'Hello\nWorld');
    pointerDownOutside();
    const s = useEditorStore.getState();
    expect(s.editingNodeId).toBeNull();
    expect(s.state.doc.pages[0].nodes['n1'].text).toBe('Hello\nWorld');
    expect(s.past).toHaveLength(1);
    expect(s.past[0].label).toBe('编辑文本');
  });

  it('未修改文本时退出 → 只关闭浮层，不 dispatch（无空历史）', () => {
    enterEditing('已有文本');
    renderStrict();
    pointerDownOutside();
    const s = useEditorStore.getState();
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
    const s = useEditorStore.getState();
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
    expect(useEditorStore.getState().editingNodeId).toBe('n1');
    act(() => {
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const s = useEditorStore.getState();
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
    const s = useEditorStore.getState();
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
    const s = useEditorStore.getState();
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
    expect(useEditorStore.getState().editingEdgeId).toBe('e1');
    expect(useEditorStore.getState().past).toHaveLength(0);
  });

  it('Enter 提交 → dispatch updateEdge，历史标签「编辑标签」', () => {
    enterEdgeEditing('');
    renderStrict();
    const ta = container.querySelector('textarea')!;
    typeText(ta, '新标签');
    act(() => {
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const s = useEditorStore.getState();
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
    const s = useEditorStore.getState();
    expect(s.editingEdgeId).toBeNull();
    expect(s.state.doc.pages[0].edges['e1'].label).toBe('原样');
    expect(s.past).toHaveLength(0);
  });

  it('未修改点击外部 → 只关闭浮层，不 dispatch（无空历史）', () => {
    enterEdgeEditing('已有');
    renderStrict();
    pointerDownOutside();
    const s = useEditorStore.getState();
    expect(s.editingEdgeId).toBeNull();
    expect(s.state.doc.pages[0].edges['e1'].label).toBe('已有');
    expect(s.past).toHaveLength(0);
  });
});
