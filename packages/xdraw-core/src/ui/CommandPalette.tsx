import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditorConfig, useEditorStore, useEditorStoreApi, useEditorTheme, usePortalContainer } from '../editor/context';
import { buildCommands, filterCommands, type Command } from './commands';

/**
 * Cmd+K 命令面板：顶部居中浮层，input 自动 focus；
 * ↑↓ 循环选择 + Enter 执行 + Esc 关闭，鼠标 hover 同步选中，点击直接执行。
 * 打开时 query 清空；焦点始终在 input 内（全局快捷键因 isEditableTarget 自然屏蔽）。
 */
export function CommandPalette() {
  const open = useEditorStore((s) => s.paletteOpen);
  const setPaletteOpen = useEditorStore((s) => s.setPaletteOpen);
  const api = useEditorStoreApi();
  const config = useEditorConfig();
  const theme = useEditorTheme();
  // 画布中心定位类命令的画布查询限定本编辑器根（多实例正确）
  const portalContainer = usePortalContainer();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // 仅打开期间构建一次命令表（run 闭包执行时才读 store，不存在过期闭包；主题取打开时快照）
  const commands = useMemo(
    () => (open ? buildCommands(api, config, theme, portalContainer) : []),
    [open, api, config, theme, portalContainer],
  );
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
      style={{ background: 'var(--backdrop)' }}
      onPointerDown={close}
    >
      {/* 定位（含 -translate-x-1/2）放外层包裹：menu-pop 动画期间 transform 会覆盖位移 */}
      <div className="absolute left-1/2 top-16 w-[420px] -translate-x-1/2">
        <div
          data-testid="command-palette"
          role="dialog"
          aria-label="命令面板"
          className="menu-pop overflow-hidden rounded-[var(--radius-l)] border border-[var(--panel-border)] bg-[var(--panel-bg)] text-[var(--text)] shadow-[var(--shadow-3)]"
          style={{ transformOrigin: 'top center' }}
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
            className="w-full border-b border-[var(--panel-border)] bg-transparent px-3 py-2 text-sm text-[var(--text)] outline-none"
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
                // 列表项视觉与 primitives/MenuItem 对齐：h-7、px-3；
                // 键盘选中 = --accent-muted 底 + --accent 文字（v0.6 M4，与 hover --hover-bg 区分）
                className={`flex h-7 w-full cursor-pointer items-center px-3 text-left text-xs transition-colors duration-100 disabled:cursor-default disabled:opacity-40${
                  i === activeIndex
                    ? ' bg-[var(--accent-muted)] text-[var(--accent)]'
                    : ' bg-transparent'
                }`}
              >
                {c.title}
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="px-3 py-2 text-xs opacity-50">无匹配命令</div>
            )}
          </div>
          {/* 页脚提示条：键位节奏与菜单项（px-3）对齐 */}
          <div
            data-testid="command-palette-footer"
            className="border-t border-[var(--panel-border)] px-3 py-1.5 text-[11px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            ↑↓ 选择 · ↵ 执行 · esc 关闭
          </div>
        </div>
      </div>
    </div>
  );
}
