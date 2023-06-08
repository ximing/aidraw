// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Menu, MenuSeparator } from './Menu';
import type { MenuEntry, MenuItem } from '../contextMenuModel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

const BASE_ITEMS: MenuItem[] = [
  { id: 'copy', label: '复制' },
  { id: 'paste', label: '粘贴', disabled: true },
  { id: 'delete', label: '删除', danger: true },
];

function renderMenu(items: MenuEntry[] = BASE_ITEMS) {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(<Menu items={items} onSelect={onSelect} onClose={onClose} testid="menu" />);
  return { onSelect, onClose };
}

describe('Menu', () => {
  it('渲染所有项：role=menu、menu-pop 类、项高 28px', () => {
    renderMenu();
    const menu = screen.getByTestId('menu');
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.className).toContain('menu-pop');
    const copy = screen.getByText('复制').closest('button')!;
    expect(copy.dataset.menuItem).toBe('copy');
    expect(copy.getAttribute('data-testid')).toBe('copy');
    expect(copy.className).toContain('h-7');
    expect(screen.getByText('粘贴')).not.toBeNull();
    expect(screen.getByText('删除')).not.toBeNull();
  });

  it('点击项触发 action + onSelect(id) + onClose', () => {
    const action = vi.fn();
    const { onSelect, onClose } = renderMenu([{ id: 'copy', label: '复制', action }]);
    fireEvent.click(screen.getByText('复制'));
    expect(action).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('copy');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('disabled 项不触发 onSelect/onClose 且呈灰态', () => {
    const { onSelect, onClose } = renderMenu();
    const paste = screen.getByText('粘贴').closest('button')!;
    fireEvent.click(paste);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(paste.disabled).toBe(true);
    expect(paste.className).toContain('opacity-40');
  });

  it('danger 项带 --danger 颜色类', () => {
    renderMenu();
    const del = screen.getByText('删除').closest('button')!;
    expect(del.className).toContain('text-[var(--danger)]');
  });

  it('MenuSeparator 渲染 role=separator', () => {
    render(<MenuSeparator />);
    expect(screen.getByRole('separator')).not.toBeNull();
  });

  it('SubMenu：带 ChevronRight 图标，初始不展开子项', () => {
    renderMenu([
      {
        id: 'lineStyle',
        label: '线型',
        children: [{ id: 'lineStyle-orthogonal', label: '正交' }],
      },
    ]);
    const row = screen.getByText('线型').closest('button')!;
    expect(row.querySelector('svg.lucide-chevron-right')).not.toBeNull();
    expect(screen.queryByText('正交')).toBeNull();
  });

  it('SubMenu：hover 展开，点击子项触发 onSelect + onClose', () => {
    const childAction = vi.fn();
    const { onSelect, onClose } = renderMenu([
      {
        id: 'lineStyle',
        label: '线型',
        children: [
          { id: 'lineStyle-orthogonal', label: '正交', action: childAction },
          { id: 'lineStyle-straight', label: '直线' },
        ],
      },
    ]);
    const row = screen.getByText('线型').closest('button')!;
    fireEvent.pointerOver(row);
    const child = screen.getByText('正交');
    fireEvent.click(child);
    expect(childAction).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('lineStyle-orthogonal');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('SubMenu：pointerOut 收起子项', () => {
    renderMenu([
      { id: 'zorder', label: '层级', children: [{ id: 'front', label: '置顶' }] },
    ]);
    const row = screen.getByText('层级').closest('button')!;
    fireEvent.pointerOver(row);
    expect(screen.queryByText('置顶')).not.toBeNull();
    fireEvent.pointerOut(row);
    expect(screen.queryByText('置顶')).toBeNull();
  });

  it('shortcut：右对齐 11px --text-secondary 提示列，无 shortcut 不渲染', () => {
    renderMenu([
      { id: 'copy', label: '复制', shortcut: '⌘C' },
      { id: 'delete', label: '删除' },
    ]);
    const hint = screen.getByTestId('copy-shortcut');
    expect(hint.textContent).toBe('⌘C');
    expect(hint.className).toContain('ml-auto');
    expect(hint.className).toContain('pl-4');
    expect(hint.className).toContain('text-[11px]');
    expect(hint.className).toContain('text-[var(--text-secondary)]');
    // 提示列挂在同一 menuitem 内
    expect(screen.getByTestId('copy').contains(hint)).toBe(true);
    expect(screen.queryByTestId('delete-shortcut')).toBeNull();
  });

  it('Esc 触发 onClose', () => {
    const { onClose } = renderMenu();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('separator 条目渲染为 role=separator，不产生 menuitem', () => {
    renderMenu([
      { id: 'copy', label: '复制' },
      { kind: 'separator' },
      { id: 'delete', label: '删除' },
    ]);
    const menu = screen.getByTestId('menu');
    expect(menu.querySelectorAll('[role="separator"]').length).toBe(1);
    expect(menu.querySelectorAll('[role="menuitem"]').length).toBe(2);
  });

  it('↓ 从首项开始高亮（--accent-muted + data-highlighted），到底循环回首项', () => {
    renderMenu();
    const copy = screen.getByTestId('copy');
    const del = screen.getByTestId('delete');
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(copy.dataset.highlighted).toBe('true');
    expect(copy.className).toContain('bg-[var(--accent-muted)]');
    // copy → delete（paste disabled 跳过）→ 回 copy
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(del.dataset.highlighted).toBe('true');
    expect(copy.dataset.highlighted).toBeUndefined();
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(copy.dataset.highlighted).toBe('true');
  });

  it('↑ 从末项开始反向循环；disabled 与 separator 不参与', () => {
    renderMenu([
      { id: 'copy', label: '复制' },
      { kind: 'separator' },
      { id: 'paste', label: '粘贴', disabled: true },
      { id: 'delete', label: '删除' },
    ]);
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(screen.getByTestId('delete').dataset.highlighted).toBe('true');
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(screen.getByTestId('copy').dataset.highlighted).toBe('true');
  });

  it('Enter 触发高亮项（action + onSelect + onClose）', () => {
    const action = vi.fn();
    const { onSelect, onClose } = renderMenu([{ id: 'copy', label: '复制', action }]);
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(action).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('copy');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Enter 落在子菜单父项上不触发、不关闭', () => {
    const { onSelect, onClose } = renderMenu([
      { id: 'zorder', label: '层级', children: [{ id: 'front', label: '置顶' }] },
      { id: 'delete', label: '删除' },
    ]);
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByTestId('zorder').dataset.highlighted).toBe('true');
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
