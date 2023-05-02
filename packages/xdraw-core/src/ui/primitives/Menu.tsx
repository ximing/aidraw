import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { MenuItem as MenuItemModel } from '../contextMenuModel';

/** 防出屏预估子菜单宽度（min-w 160 + 边距） */
const SUBMENU_WIDTH = 180;

/** 菜单面板统一样式：圆角 --radius-l、阴影 --shadow-2、py-1；全走 token */
const PANEL_CLASS = [
  'min-w-[160px] py-1',
  'rounded-[var(--radius-l)] border border-[var(--panel-border)]',
  'bg-[var(--panel-bg)] text-[var(--text)] shadow-[var(--shadow-2)]',
].join(' ');

export interface MenuProps {
  items: MenuItemModel[];
  onSelect: (id: string) => void;
  onClose: () => void;
  className?: string;
  testid?: string;
}

/**
 * 菜单面板：消费 contextMenuModel 的 MenuItem 模型。
 * 根元素挂 `menu-pop` 动效类（index.css：opacity+scale --anim-med ease-out）。
 * Esc（捕获阶段）触发 onClose；定位与点外关闭由消费方负责（fixed/absolute 容器包裹）。
 */
export function Menu({ items, onSelect, onClose, className, testid }: MenuProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="menu"
      data-testid={testid}
      className={`menu-pop ${PANEL_CLASS}${className ? ` ${className}` : ''}`}
    >
      {items.map((item) =>
        item.children !== undefined && item.children.length > 0 ? (
          <SubMenu key={item.id} item={item} onSelect={onSelect} onClose={onClose} />
        ) : (
          <MenuItem key={item.id} item={item} onSelect={onSelect} onClose={onClose} />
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
}

/** 单个菜单项：高 28px；danger 用 --danger；disabled 灰态且不触发；含 children 的项点击不触发选择。
 *  data-testid 取 item.id，消费方（如 TopBar 文件菜单）可凭 id 稳定定位 */
export function MenuItem({ item, onSelect, onClose, trailing }: MenuItemProps) {
  const hasChildren = item.children !== undefined && item.children.length > 0;
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={item.id}
      data-menu-item={item.id}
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
        item.danger ? 'text-[var(--danger)]' : '',
      ].join(' ')}
    >
      <span>{item.label}</span>
      {trailing}
    </button>
  );
}

/** 分组分隔线 */
export function MenuSeparator() {
  return <div role="separator" className="mx-2 my-1 h-px bg-[var(--panel-border)]" />;
}

/** 子菜单：hover 展开（ChevronRight 指示）；右侧空间不足时左弹防出屏；支持多级嵌套 */
export function SubMenu({ item, onSelect, onClose }: MenuItemProps) {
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
