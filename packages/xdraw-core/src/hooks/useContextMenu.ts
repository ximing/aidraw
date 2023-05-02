import { useCallback, useState } from 'react';
import type { HitTarget } from '../interactions/machine';

export interface ContextMenuInfo {
  /** 视口（client）坐标，ContextMenu 以 position:fixed 定位 */
  x: number;
  y: number;
  target: HitTarget;
}

/** 右键菜单开关状态：Canvas onContextMenu 调 open，ContextMenu 渲染 menu 并调 close */
export function useContextMenu(): {
  menu: ContextMenuInfo | null;
  open: (e: { clientX: number; clientY: number }, target: HitTarget) => void;
  close: () => void;
} {
  const [menu, setMenu] = useState<ContextMenuInfo | null>(null);
  const open = useCallback((e: { clientX: number; clientY: number }, target: HitTarget) => {
    setMenu({ x: e.clientX, y: e.clientY, target });
  }, []);
  const close = useCallback(() => setMenu(null), []);
  return { menu, open, close };
}
