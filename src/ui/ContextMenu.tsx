import { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { currentPage } from '../core/state/initial';
import { readClipboard } from '../store/clipboard';
import { buildMenu, type MenuItem } from './contextMenuModel';
import type { ContextMenuInfo } from '../hooks/useContextMenu';

/** 防出屏预留宽度（min-w 160 + 边距） */
const MENU_WIDTH = 180;
const ITEM_HEIGHT = 28;

const panelClass = 'min-w-[160px] rounded-lg border py-1 shadow-lg';
const panelStyle = {
  background: 'var(--panel-bg)',
  borderColor: 'var(--panel-border)',
  color: 'var(--text)',
};

function MenuRow({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const [subOpen, setSubOpen] = useState(false);
  const hasChildren = item.children !== undefined && item.children.length > 0;
  return (
    <div
      className="relative"
      onPointerEnter={() => setSubOpen(true)}
      onPointerLeave={() => setSubOpen(false)}
    >
      <button
        type="button"
        data-menu-item={item.id}
        disabled={item.disabled}
        onClick={() => {
          if (hasChildren) return;
          item.action?.();
          onClose();
        }}
        className="flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-1.5 text-left text-xs hover:bg-[var(--hover-bg)] disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
        style={{ color: item.danger ? 'var(--danger)' : 'var(--text)' }}
      >
        <span>{item.label}</span>
        {hasChildren && <span className="opacity-50">▶</span>}
      </button>
      {hasChildren && subOpen && (
        <div
          className={`absolute left-full top-0 z-50 ${panelClass}`}
          style={panelStyle}
        >
          {item.children!.map((c) => (
            <button
              key={c.id}
              type="button"
              data-menu-item={c.id}
              disabled={c.disabled}
              onClick={() => {
                c.action?.();
                onClose();
              }}
              className="flex w-full cursor-pointer items-center px-3 py-1.5 text-left text-xs whitespace-nowrap hover:bg-[var(--hover-bg)] disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
              style={{ color: c.danger ? 'var(--danger)' : 'var(--text)' }}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** 右键上下文菜单：fixed 定位，Esc/点外/滚动关闭，防出屏 clamp；动作全部走既有 dispatch 组合 */
export function ContextMenu({ menu, onClose }: { menu: ContextMenuInfo | null; onClose: () => void }) {
  const state = useEditorStore((s) => s.state);
  const ref = useRef<HTMLDivElement>(null);

  // 菜单打开期间：Esc（捕获阶段拦截，避免连带清空选区）、点外、滚动关闭
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && e.target instanceof Node && ref.current.contains(e.target)) return;
      onClose();
    };
    const onWheel = () => onClose();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('wheel', onWheel, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('wheel', onWheel, true);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const page = currentPage(state);
  const { nodeIds } = state.selection;
  const kind =
    menu.target.kind === 'node' ? 'node' : menu.target.kind === 'edge' ? 'edge' : 'canvas';
  const items = buildMenu({
    kind,
    canPaste: readClipboard() !== null,
    isGrouped: nodeIds.some((id) => page.nodes[id]?.groupId != null),
    multiCount: nodeIds.length,
  });

  // 防出屏：clamp 到窗口内（高度按项数估算）
  const x = Math.max(0, Math.min(menu.x, window.innerWidth - MENU_WIDTH));
  const y = Math.max(0, Math.min(menu.y, window.innerHeight - (items.length * ITEM_HEIGHT + 12)));

  return (
    <div
      ref={ref}
      data-testid="context-menu"
      className={`fixed z-50 ${panelClass}`}
      style={{ ...panelStyle, left: x, top: y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => (
        <MenuRow key={item.id} item={item} onClose={onClose} />
      ))}
    </div>
  );
}
