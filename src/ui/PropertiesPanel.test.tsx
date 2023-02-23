// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PropertiesPanel } from './PropertiesPanel';
import { useEditorStore } from '../store/editorStore';
import { createNode, createPage } from '../core/model/factories';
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

beforeEach(() => {
  useEditorStore.setState({ state: seedState(), past: [], future: [], transient: null });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<PropertiesPanel />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const xInput = () => container.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
const nodeX = () => useEditorStore.getState().state.doc.pages[0].nodes['n1'].x;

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
    expect(useEditorStore.getState().past).toHaveLength(0);
  });

  it('合法输入（含负数、小数）正常生效', () => {
    typeAndBlur(xInput(), '-12.5');
    expect(nodeX()).toBe(-12.5);
    expect(useEditorStore.getState().past).toHaveLength(1);
  });
});
