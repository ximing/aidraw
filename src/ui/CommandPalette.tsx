import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { buildCommands, filterCommands, type Command } from './commands';

/**
 * Cmd+K 命令面板：顶部居中浮层，input 自动 focus；
 * ↑↓ 循环选择 + Enter 执行 + Esc 关闭，鼠标 hover 同步选中，点击直接执行。
 * 打开时 query 清空；焦点始终在 input 内（全局快捷键因 isEditableTarget 自然屏蔽）。
 */
export function CommandPalette() {
  const open = useEditorStore((s) => s.paletteOpen);
  const setPaletteOpen = useEditorStore((s) => s.setPaletteOpen);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // 仅打开期间构建一次命令表（run 闭包执行时才读 store，不存在过期闭包）
  const commands = useMemo(() => (open ? buildCommands() : []), [open]);
  const filtered = useMemo(() => filterCommands(commands, query), [commands, query]);
  // 过滤结果收缩时钳位选中下标
  const activeIndex = Math.min(active, Math.max(filtered.length - 1, 0));

  // 打开：清空输入、重置选中、聚焦 input
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
  }, [open]);

  // 选中项滚动到可见区
  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, filtered]);

  if (!open) return null;

  const close = () => setPaletteOpen(false);
  const runCommand = (c: Command) => {
    if (c.disabled) return;
    close();
    c.run();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // CJK IME 组合中 Enter/Escape/方向键归属于输入法
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const c = filtered[activeIndex];
      if (c) runCommand(c);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  return (
    <div
      data-testid="command-palette-backdrop"
      className="fixed inset-0 z-50"
      onPointerDown={close}
    >
      <div
        data-testid="command-palette"
        role="dialog"
        aria-label="命令面板"
        className="absolute left-1/2 top-16 w-[420px] -translate-x-1/2 overflow-hidden rounded-lg border shadow-xl"
        style={{
          background: 'var(--panel-bg)',
          borderColor: 'var(--panel-border)',
          color: 'var(--text)',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          data-testid="command-palette-input"
          value={query}
          placeholder="输入命令或形状名称…"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="w-full bg-transparent px-3 py-2 text-sm"
          style={{
            color: 'var(--text)',
            outline: 'none',
            borderBottom: '1px solid var(--panel-border)',
          }}
        />
        <div ref={listRef} data-testid="command-palette-list" className="max-h-[320px] overflow-y-auto py-1">
          {filtered.map((c, i) => (
            <button
              key={c.id}
              type="button"
              data-command-id={c.id}
              data-active={i === activeIndex}
              disabled={c.disabled}
              // 保持 input 焦点：↑↓/Enter 在 hover 后仍可用
              onPointerDown={(e) => e.preventDefault()}
              onPointerEnter={() => setActive(i)}
              onClick={() => runCommand(c)}
              className={`flex w-full cursor-pointer items-center px-3 py-1.5 text-left text-xs disabled:cursor-default disabled:opacity-40${
                i === activeIndex ? ' bg-[var(--hover-bg)]' : ' bg-transparent'
              }`}
              style={{ color: 'var(--text)' }}
            >
              {c.title}
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="px-3 py-2 text-xs opacity-50">无匹配命令</div>
          )}
        </div>
      </div>
    </div>
  );
}
