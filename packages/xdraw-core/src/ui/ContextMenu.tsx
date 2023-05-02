import { useEffect, useRef } from 'react';
import { useEditorStore, useEditorStoreApi } from '../editor/context';
import { currentPage } from '../core/state/initial';
import { readClipboard } from '../store/clipboard';
import { buildMenu } from './contextMenuModel';
import { Menu } from './primitives/Menu';
import type { ContextMenuInfo } from '../hooks/useContextMenu';

/** 防出屏预留宽度（min-w 160 + 边距） */
const MENU_WIDTH = 180;
/** 与 primitives/Menu 项高（h-7）一致，供 clamp 估算 */
const ITEM_HEIGHT = 28;

/**
 * 右键上下文菜单：菜单体消费 Menu primitives（面板/项/子菜单视觉统一）。
 * 本组件只负责：fixed 定位 + clamp 防出屏、Esc（捕获）/点外/滚动关闭。
 */
export function ContextMenu({ menu, onClose }: { menu: ContextMenuInfo | null; onClose: () => void }) {
  const state = useEditorStore((s) => s.state);
  const api = useEditorStoreApi();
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
  const items = buildMenu(api, {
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
      className="fixed z-50"
      style={{ left: x, top: y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 动作在 item.action 闭包内，onSelect 无需再处理 */}
      <Menu items={items} onSelect={() => {}} onClose={onClose} />
    </div>
  );
}
