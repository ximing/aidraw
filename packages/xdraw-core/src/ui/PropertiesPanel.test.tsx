// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PropertiesPanel } from './PropertiesPanel';
import { createEditorStore, type EditorStoreApi } from '../store/editorStore';
import { EditorProvider } from '../editor/context';
import { createEdge, createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

function seedState(): EditorState {
  const page = createPage('P1', pid);
  const n = createNode('rect', 100, 50, 'n1');
  page.nodes[n.id] = n;
  page.nodeOrder.push(n.id);
  return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection: { nodeIds: ['n1'], edgeIds: [] }, meta: { currentPageId: pid } };
}

let container: HTMLDivElement;
let root: Root;
let store: EditorStoreApi;

// createRoot 直渲（container 查询 + 首渲染即带种子态），Provider 手动包裹；store 每用例新实例
beforeEach(() => {
  store = createEditorStore();
  store.setState({ state: seedState(), past: [], future: [], transient: null });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <EditorProvider value={{ store, config: {}, theme: 'light', portalContainer: null }}>
        <PropertiesPanel />
      </EditorProvider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const xInput = () => container.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
const nodeX = () => store.getState().state.doc.pages[0].nodes['n1'].x;

function typeAndBlur(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    input.focus();
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.blur();
  });
}

describe('PropertiesPanel NumberInput', () => {
  it('拒绝 Infinity / 1e999：不 dispatch，文档不产生非法值', () => {
    typeAndBlur(xInput(), 'Infinity');
    expect(nodeX()).toBe(100);
    typeAndBlur(xInput(), '1e999');
    expect(nodeX()).toBe(100);
    typeAndBlur(xInput(), '-Infinity');
    expect(nodeX()).toBe(100);
    expect(store.getState().past).toHaveLength(0);
  });

  it('合法输入（含负数、小数）正常生效', () => {
    typeAndBlur(xInput(), '-12.5');
    expect(nodeX()).toBe(-12.5);
    expect(store.getState().past).toHaveLength(1);
  });
});

describe('PropertiesPanel 边模式', () => {
  function seedEdgeSelection(): EditorState {
    const page = createPage('P1', pid);
    const a = createNode('rect', 0, 0, 'a');
    const b = createNode('rect', 300, 0, 'b');
    page.nodes = { a, b };
    page.nodeOrder = ['a', 'b'];
    const e = createEdge({ nodeId: 'a', anchor: 'right' }, { nodeId: 'b', anchor: 'left' }, 'e1');
    page.edges = { e1: e };
    page.edgeOrder = ['e1'];
    return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection: { nodeIds: [], edgeIds: ['e1'] }, meta: { currentPageId: pid } };
  }

  const edge = () => store.getState().state.doc.pages[0].edges['e1'];

  beforeEach(() => {
    act(() => {
      store.setState({ state: seedEdgeSelection(), past: [], future: [], transient: null });
    });
  });

  it('选中单条边 → 渲染边样式控件（无节点控件）', () => {
    expect(container.querySelector('select')).not.toBeNull();
    expect(container.querySelector('input[data-edge-attr="dash"]')).not.toBeNull();
    expect(container.querySelector('input[data-edge-attr="arrowStart"]')).not.toBeNull();
    expect(container.querySelector('input[data-edge-attr="arrowEnd"]')).not.toBeNull();
    expect(container.textContent).toContain('边样式');
    expect(container.textContent).not.toContain('字号');
  });

  it('切线型为 curved → updateEdge 入历史，undo 还原', () => {
    const select = container.querySelector<HTMLSelectElement>('select')!;
    expect(select.value).toBe('orthogonal');
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    act(() => {
      select.focus();
      setter.call(select, 'curved');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      select.blur();
    });
    expect(edge().lineStyle).toBe('curved');
    expect(store.getState().past).toHaveLength(1);
    act(() => store.getState().undo());
    expect(edge().lineStyle).toBe('orthogonal');
  });

  it('虚线/起点箭头 checkbox → updateEdge', () => {
    const dash = container.querySelector<HTMLInputElement>('input[data-edge-attr="dash"]')!;
    act(() => dash.click());
    expect(edge().dash).toBe(true);
    const arrowStart = container.querySelector<HTMLInputElement>('input[data-edge-attr="arrowStart"]')!;
    act(() => arrowStart.click());
    expect(edge().arrowStart).toBe(true);
  });

  it('颜色/粗细 → updateEdge', () => {
    const color = container.querySelector<HTMLInputElement>('input[type="color"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      color.focus();
      setter.call(color, '#ff0000');
      color.dispatchEvent(new Event('input', { bubbles: true }));
      color.blur();
    });
    expect(edge().stroke).toBe('#ff0000');
    const width = container.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
    typeAndBlur(width, '4');
    expect(edge().strokeWidth).toBe(4);
  });
});

describe('PropertiesPanel image 节点', () => {
  function seedImageSelection(): EditorState {
    const page = createPage('P1', pid);
    const n = createNode('image', 10, 20, 'img1');
    page.nodes[n.id] = n;
    page.nodeOrder.push(n.id);
    return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection: { nodeIds: ['img1'], edgeIds: [] }, meta: { currentPageId: pid } };
  }

  it('隐藏填充/描边 Row（无颜色控件），其余 section 保留', () => {
    act(() => {
      store.setState({ state: seedImageSelection(), past: [], future: [], transient: null });
    });
    expect(container.querySelector('input[type="color"]')).toBeNull();
    expect(container.textContent).not.toContain('填充');
    expect(container.textContent).not.toContain('描边');
    // 位置尺寸/文字/角度 section 仍在
    expect(container.textContent).toContain('位置尺寸');
    expect(container.textContent).toContain('字号');
    expect(container.textContent).toContain('角度');
    expect(container.querySelector('input[inputmode="decimal"]')).not.toBeNull();
  });
});

describe('PropertiesPanel 锁定', () => {
  it('lock-toggle 切换 locked（updateNode 入历史），锁定后其余控件禁用', () => {
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="lock-toggle"]')!;
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    act(() => toggle.click());
    const node = store.getState().state.doc.pages[0].nodes['n1'];
    expect(node.locked).toBe(true);
    expect(store.getState().past[store.getState().past.length - 1]!.label).toBe('修改属性');
    // 锁定后：fieldset disabled 禁用属性控件（表单元素经 fieldset 继承禁用，非自身 disabled）
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    const fieldset = container.querySelector('fieldset')!;
    expect(fieldset.disabled).toBe(true);
    expect(fieldset.contains(xInput())).toBe(true);
    // 再点解锁（toggle 在 fieldset 外，不受 disabled 影响）
    act(() => toggle.click());
    expect(store.getState().state.doc.pages[0].nodes['n1'].locked).toBe(false);
    expect(fieldset.disabled).toBe(false);
  });
});

describe('PropertiesPanel 文字增强控件', () => {
  const node = () => store.getState().state.doc.pages[0].nodes['n1'];

  it('行高 NumberInput → updateNode lineHeight（下限 0.5）', () => {
    const inputs = container.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]');
    // 顺序：位置x/位置y/宽/高/描边宽/字号/行高/角度
    const lineHeightInput = inputs[6]!;
    typeAndBlur(lineHeightInput, '2');
    expect(node().lineHeight).toBe(2);
    typeAndBlur(lineHeightInput, '0.1');
    expect(node().lineHeight).toBe(0.5);
  });

  it('对齐/列表 SelectRow → updateNode textAlign/listType', () => {
    const selects = container.querySelectorAll<HTMLSelectElement>('select');
    expect(selects.length).toBeGreaterThanOrEqual(2);
    const alignSel = selects[0]!;
    const listSel = selects[1]!;
    act(() => {
      alignSel.value = 'left';
      alignSel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(node().textAlign).toBe('left');
    act(() => {
      listSel.value = 'bullet';
      listSel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(node().listType).toBe('bullet');
    expect(store.getState().past[store.getState().past.length - 1]!.label).toBe('修改属性');
  });
});
