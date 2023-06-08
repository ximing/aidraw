import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { isSeparator, type MenuEntry, type MenuItem as MenuItemModel } from '../contextMenuModel';

/** 防出屏预估子菜单宽度（min-w 160 + 边距） */
const SUBMENU_WIDTH = 180;

/** 菜单面板统一样式：圆角 --radius-l、阴影 --shadow-2、py-1；全走 token */
const PANEL_CLASS = [
  'min-w-[160px] py-1',
  'rounded-[var(--radius-l)] border border-[var(--panel-border)]',
  'bg-[var(--panel-bg)] text-[var(--text)] shadow-[var(--shadow-2)]',
].join(' ');

export interface MenuProps {
  items: MenuEntry[];
  onSelect: (id: string) => void;
  onClose: () => void;
  className?: string;
  testid?: string;
}

/**
 * 菜单面板：消费 contextMenuModel 的 MenuEntry 模型（普通项 + separator 分隔线）。
 * 根元素挂 `menu-pop` 动效类（index.css：opacity+scale --anim-med ease-out）。
 * 键盘（v0.6 M4，捕获阶段监听 window）：↑↓ 在可触发项间循环高亮（--accent-muted）、
 * Enter 触发高亮项、Esc 关闭；均 stopPropagation，避免穿透到画布微移/清空选区。
 * 定位与点外关闭由消费方负责（fixed/absolute 容器包裹）。
 */
export function Menu({ items, onSelect, onClose, className, testid }: MenuProps) {
  // 键盘高亮下标（作用于 actionable 序列；-1 = 无高亮，首次方向键落到首/末项）
  const [activeIndex, setActiveIndex] = useState(-1);
  // 可键盘触发的顶层项：非分隔线、非 disabled（含子菜单父项，高亮但 Enter 不触发）
  const actionable = items.filter(
    (e): e is MenuItemModel => !isSeparator(e) && !e.disabled,
  );

  useEffect(() => {
    // effect 内自算 actionable（与渲染侧同源），保持 deps 完整
    const actionable = items.filter(
      (e): e is MenuItemModel => !isSeparator(e) && !e.disabled,
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Enter') {
        const item = actionable[activeIndex];
        // 子菜单父项 Enter 不触发（点击同样不触发，行为一致）
        if (!item || (item.children !== undefined && item.children.length > 0)) return;
        item.action?.();
        onSelect(item.id);
        onClose();
        return;
      }
      const len = actionable.length;
      if (len === 0) return;
      // 初始 -1（无高亮）：↓ 落首项、↑ 落末项；之后循环
      setActiveIndex((i) =>
        e.key === 'ArrowDown'
          ? i < 0 ? 0 : (i + 1) % len
          : i < 0 ? len - 1 : (i - 1 + len) % len,
      );
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [items, activeIndex, onSelect, onClose]);

  const highlightedId = activeIndex >= 0 ? actionable[activeIndex]?.id : undefined;

  return (
    <div
      role="menu"
      data-testid={testid}
      className={`menu-pop ${PANEL_CLASS}${className ? ` ${className}` : ''}`}
    >
      {items.map((entry, i) =>
        isSeparator(entry) ? (
          <MenuSeparator key={`sep-${i}`} />
        ) : entry.children !== undefined && entry.children.length > 0 ? (
          <SubMenu
            key={entry.id}
            item={entry}
            onSelect={onSelect}
            onClose={onClose}
            highlighted={entry.id === highlightedId}
          />
        ) : (
          <MenuItem
            key={entry.id}
            item={entry}
            onSelect={onSelect}
            onClose={onClose}
            highlighted={entry.id === highlightedId}
          />
        ),
      )}
    </div>
  );
}

export interface MenuItemProps {
  item: MenuItemModel;
  onSelect: (id: string) => void;
  onClose: () => void;
  /** 行尾附加内容（如 SubMenu 的 ChevronRight） */
  trailing?: ReactNode;
  /** 键盘高亮（↑↓ 循环）：背景 --accent-muted，与鼠标 hover（--hover-bg）区分 */
  highlighted?: boolean;
}

/** 单个菜单项：高 28px；danger 用 --danger；disabled 灰态且不触发；含 children 的项点击不触发选择。
 *  data-testid 取 item.id，消费方（如 TopBar 文件菜单）可凭 id 稳定定位 */
export function MenuItem({ item, onSelect, onClose, trailing, highlighted = false }: MenuItemProps) {
  const hasChildren = item.children !== undefined && item.children.length > 0;
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={item.id}
      data-menu-item={item.id}
      data-highlighted={highlighted || undefined}
      disabled={item.disabled}
      onClick={() => {
        if (hasChildren) return;
        item.action?.();
        onSelect(item.id);
        onClose();
      }}
      className={[
        'flex h-7 w-full cursor-pointer items-center justify-between gap-4 px-3 text-left text-xs whitespace-nowrap',
        'transition-colors duration-100 hover:bg-[var(--hover-bg)]',
        'disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent',
        highlighted ? 'bg-[var(--accent-muted)]' : '',
        item.danger ? 'text-[var(--danger)]' : '',
      ].join(' ')}
    >
      <span>{item.label}</span>
      {item.shortcut && (
        <span
          data-testid={`${item.id}-shortcut`}
          className="ml-auto pl-4 text-[11px] text-[var(--text-secondary)]"
        >
          {item.shortcut}
        </span>
      )}
      {trailing}
    </button>
  );
}

/** 分组分隔线 */
export function MenuSeparator() {
  return <div role="separator" className="mx-2 my-1 h-px bg-[var(--panel-border)]" />;
}

/** 子菜单：hover 展开（ChevronRight 指示）；右侧空间不足时左弹防出屏；支持多级嵌套 */
export function SubMenu({ item, onSelect, onClose, highlighted }: MenuItemProps) {
  const [open, setOpen] = useState(false);
  const [flipLeft, setFlipLeft] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const children = item.children ?? [];

  const show = () => {
    const rect = rowRef.current?.getBoundingClientRect();
    setFlipLeft(rect !== undefined && rect.right + SUBMENU_WIDTH > window.innerWidth);
    setOpen(true);
  };

  return (
    <div
      ref={rowRef}
      className="relative"
      onPointerEnter={show}
      onPointerLeave={() => setOpen(false)}
    >
      <MenuItem
        item={item}
        onSelect={onSelect}
        onClose={onClose}
        highlighted={highlighted}
        trailing={<ChevronRight size={14} className="opacity-50" />}
      />
      {open && (
        <div
          role="menu"
          className={`menu-pop absolute top-0 z-50 ${flipLeft ? 'right-full' : 'left-full'} ${PANEL_CLASS}`}
        >
          {children.map((c) =>
            c.children !== undefined && c.children.length > 0 ? (
              <SubMenu key={c.id} item={c} onSelect={onSelect} onClose={onClose} />
            ) : (
              <MenuItem key={c.id} item={c} onSelect={onSelect} onClose={onClose} />
            ),
          )}
        </div>
      )}
    </div>
  );
}
