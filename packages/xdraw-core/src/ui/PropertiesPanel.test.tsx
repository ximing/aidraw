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

const xInput = () => container.querySelector<HTMLInputElement>('input[aria-label="X"]')!;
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

describe('PropertiesPanel 外壳', () => {
  it('面板容器带 properties-panel 锚点', () => {
    expect(container.querySelector('[data-testid="properties-panel"]')).not.toBeNull();
  });
});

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
    expect(container.querySelector('input[data-testid="edge-dash"]')).not.toBeNull();
    expect(container.querySelector('input[data-testid="edge-arrow-start"]')).not.toBeNull();
    expect(container.querySelector('input[data-testid="edge-arrow-end"]')).not.toBeNull();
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
    const dash = container.querySelector<HTMLInputElement>('input[data-testid="edge-dash"]')!;
    act(() => dash.click());
    expect(edge().dash).toBe(true);
    const arrowStart = container.querySelector<HTMLInputElement>('input[data-testid="edge-arrow-start"]')!;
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
    // 位置尺寸/文字 section 仍在，角度并入位置尺寸（前缀图标 + aria-label）
    expect(container.textContent).toContain('位置尺寸');
    expect(container.textContent).toContain('字号');
    expect(container.querySelector('input[aria-label="角度"]')).not.toBeNull();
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
    const lineHeightInput = container.querySelector<HTMLInputElement>('input[aria-label="行高"]')!;
    typeAndBlur(lineHeightInput, '2');
    expect(node().lineHeight).toBe(2);
    typeAndBlur(lineHeightInput, '0.1');
    expect(node().lineHeight).toBe(0.5);
  });

  it('对齐 SegmentedControl → updateNode textAlign', () => {
    const group = container.querySelector('[data-testid="text-align"]')!;
    expect(group).not.toBeNull();
    const leftBtn = group.querySelector<HTMLButtonElement>('button[aria-label="左对齐"]')!;
    act(() => leftBtn.click());
    expect(node().textAlign).toBe('left');
    expect(leftBtn.getAttribute('aria-pressed')).toBe('true');
    const rightBtn = group.querySelector<HTMLButtonElement>('button[aria-label="右对齐"]')!;
    act(() => rightBtn.click());
    expect(node().textAlign).toBe('right');
  });

  it('列表 SelectRow → updateNode listType', () => {
    // 节点模式下唯一 select（对齐已改 SegmentedControl）
    const listSel = container.querySelector<HTMLSelectElement>('select')!;
    expect(listSel).not.toBeNull();
    act(() => {
      listSel.value = 'bullet';
      listSel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(node().listType).toBe('bullet');
    expect(store.getState().past[store.getState().past.length - 1]!.label).toBe('修改属性');
  });
});

describe('PropertiesPanel 多选对齐分布', () => {
  function seedMultiSelection(count: 2 | 3): EditorState {
    const page = createPage('P1', pid);
    const a = createNode('rect', 10, 0, 'a');
    const b = createNode('rect', 120, 30, 'b');
    page.nodes = { a, b };
    page.nodeOrder = ['a', 'b'];
    const nodeIds = ['a', 'b'];
    if (count === 3) {
      const c = createNode('rect', 60, 80, 'c');
      page.nodes[c.id] = c;
      page.nodeOrder.push(c.id);
      nodeIds.push(c.id);
    }
    return { doc: { version: DOC_VERSION, name: 'test', pages: [page] }, selection: { nodeIds, edgeIds: [] }, meta: { currentPageId: pid } };
  }

  const nodeById = (id: string) => store.getState().state.doc.pages[0].nodes[id]!;

  it('3 节点：图标按钮渲染 + 左对齐单条 Transaction；分布可用', () => {
    act(() => {
      store.setState({ state: seedMultiSelection(3), past: [], future: [], transient: null });
    });
    expect(container.textContent).toContain('已选中 3 个对象');
    // 6 对齐 + 2 分布图标按钮
    for (const mode of ['left', 'centerX', 'right', 'top', 'centerY', 'bottom']) {
      expect(container.querySelector(`[data-testid="align-${mode}"]`)).not.toBeNull();
    }
    const distH = container.querySelector<HTMLButtonElement>('[data-testid="distribute-h"]')!;
    const distV = container.querySelector<HTMLButtonElement>('[data-testid="distribute-v"]')!;
    expect(distH.disabled).toBe(false);
    expect(distV.disabled).toBe(false);

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="align-left"]')!.click());
    expect(nodeById('a').x).toBe(10);
    expect(nodeById('b').x).toBe(10);
    expect(nodeById('c').x).toBe(10);
    expect(store.getState().past).toHaveLength(1);
    act(() => store.getState().undo());
    expect(nodeById('b').x).toBe(120);
  });

  it('2 节点：分布按钮禁用（<3），对齐可用', () => {
    act(() => {
      store.setState({ state: seedMultiSelection(2), past: [], future: [], transient: null });
    });
    expect(container.textContent).toContain('已选中 2 个对象');
    expect(container.querySelector<HTMLButtonElement>('[data-testid="distribute-h"]')!.disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('[data-testid="distribute-v"]')!.disabled).toBe(true);
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="align-top"]')!.click());
    expect(nodeById('a').y).toBe(0);
    expect(nodeById('b').y).toBe(0);
  });
});
