// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ContextMenu } from './ContextMenu';
import { useEditorStore } from '../store/editorStore';
import { createNode, createPage } from '../core/model/factories';
import { DOC_VERSION } from '../core/model/migrate';
import { readClipboard, resetClipboard } from '../store/clipboard';
import type { EditorState } from '../core/model/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pid = 'p1';

function seedState(): EditorState {
  const page = createPage('P1', pid);
  const n = createNode('rect', 100, 50, 'n1');
  page.nodes[n.id] = n;
  page.nodeOrder.push(n.id);
  return {
    doc: { version: DOC_VERSION, name: 'test', pages: [page] },
    selection: { nodeIds: ['n1'], edgeIds: [] },
    meta: { currentPageId: pid },
  };
}

const nodeMenu = { x: 10, y: 10, target: { kind: 'node', id: 'n1' } as const };

function renderMenu(menu: Parameters<typeof ContextMenu>[0]['menu'] = nodeMenu) {
  const onClose = vi.fn();
  render(<ContextMenu menu={menu} onClose={onClose} />);
  return { onClose };
}

beforeEach(() => {
  resetClipboard();
  useEditorStore.setState({ state: seedState(), past: [], future: [], transient: null });
});

afterEach(cleanup);

describe('ContextMenu', () => {
  it('菜单体消费 Menu primitives：role=menu 面板，data-menu-item 保留', () => {
    renderMenu();
    const wrap = screen.getByTestId('context-menu');
    expect(wrap.querySelector('[role="menu"]')).not.toBeNull();
    expect(wrap.querySelector('[data-menu-item="copy"]')).not.toBeNull();
    expect(wrap.querySelector('[data-menu-item="delete"]')).not.toBeNull();
    expect(wrap.querySelector('[data-menu-item="zorder"]')).not.toBeNull();
  });

  it('定位 clamp：坐标不超出窗口右/下边界', () => {
    renderMenu({ x: 99999, y: 99999, target: { kind: 'canvas' } });
    const wrap = screen.getByTestId('context-menu');
    expect(wrap.className).toContain('fixed');
    expect(parseFloat(wrap.style.left)).toBeLessThanOrEqual(window.innerWidth - 180);
    expect(parseFloat(wrap.style.top)).toBeLessThanOrEqual(window.innerHeight);
  });

  it('真实指针序列（pointerdown→click）点「复制」：动作执行且菜单关闭', () => {
    const { onClose } = renderMenu();
    const copy = screen.getByTestId('context-menu').querySelector('[data-menu-item="copy"]')!;
    // 真实浏览器 click 前必发 pointerdown；window 级点外关闭监听不得抢先触发 onClose
    fireEvent.pointerDown(copy);
    fireEvent.click(copy);
    expect(readClipboard()).not.toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('真实指针序列点「删除」：节点移除且菜单关闭', () => {
    const { onClose } = renderMenu();
    const del = screen.getByTestId('context-menu').querySelector('[data-menu-item="delete"]')!;
    fireEvent.pointerDown(del);
    fireEvent.click(del);
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']).toBeUndefined();
    expect(onClose).toHaveBeenCalled();
  });

  it('子菜单：hover 展开「层级」，子项真实序列点击执行并关闭', () => {
    const { onClose } = renderMenu();
    const wrap = screen.getByTestId('context-menu');
    const zorder = wrap.querySelector('[data-menu-item="zorder"]')!;
    expect(wrap.querySelector('[data-menu-item="front"]')).toBeNull();
    fireEvent.pointerOver(zorder);
    const front = wrap.querySelector('[data-menu-item="front"]')!;
    expect(front).not.toBeNull();
    fireEvent.pointerDown(front);
    fireEvent.click(front);
    expect(useEditorStore.getState().past.length).toBe(1);
    expect(onClose).toHaveBeenCalled();
  });

  it('点外（window pointerdown）关闭且不执行任何动作', () => {
    const { onClose } = renderMenu();
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(readClipboard()).toBeNull();
    expect(useEditorStore.getState().state.doc.pages[0].nodes['n1']).not.toBeUndefined();
  });

  it('Esc 关闭菜单', () => {
    const { onClose } = renderMenu();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('滚动（window wheel）关闭菜单', () => {
    const { onClose } = renderMenu();
    fireEvent.wheel(window);
    expect(onClose).toHaveBeenCalled();
  });
});
