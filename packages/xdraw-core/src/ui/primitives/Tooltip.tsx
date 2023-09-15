import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { usePortalContainer } from '../../editor/context';
import { TooltipOpenContext } from './tooltipContext';

const SHOW_DELAY_MS = 400;
const GAP = 6;
const VIEWPORT_MARGIN = 4;

export type TooltipSide = 'top' | 'right' | 'bottom' | 'left';

export interface TooltipProps {
  label: string;
  side?: TooltipSide;
  /** 触发器额外类名。网格/通栏行需要 w-full，默认 inline-flex 撑不满格子 */
  className?: string;
  children: ReactNode;
}

interface Point {
  x: number;
  y: number;
}

function computePosition(trigger: DOMRect, tip: DOMRect, side: TooltipSide): Point {
  let x = 0;
  let y = 0;
  switch (side) {
    case 'top':
      x = trigger.left + trigger.width / 2 - tip.width / 2;
      y = trigger.top - tip.height - GAP;
      break;
    case 'bottom':
      x = trigger.left + trigger.width / 2 - tip.width / 2;
      y = trigger.bottom + GAP;
      break;
    case 'left':
      x = trigger.left - tip.width - GAP;
      y = trigger.top + trigger.height / 2 - tip.height / 2;
      break;
    case 'right':
      x = trigger.right + GAP;
      y = trigger.top + trigger.height / 2 - tip.height / 2;
      break;
  }
  // clamp 防出屏
  const maxX = Math.max(VIEWPORT_MARGIN, window.innerWidth - tip.width - VIEWPORT_MARGIN);
  const maxY = Math.max(VIEWPORT_MARGIN, window.innerHeight - tip.height - VIEWPORT_MARGIN);
  return {
    x: Math.min(Math.max(x, VIEWPORT_MARGIN), maxX),
    y: Math.min(Math.max(y, VIEWPORT_MARGIN), maxY),
  };
}

/**
 * 轻量 tooltip：hover/focus 400ms 后显示，fixed 定位 + clamp 防出屏。
 * 子元素包一层 inline-flex span 作为触发器（disabled button 也能触发）。
 */
export function Tooltip({ label, side = 'top', className, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState<Point | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // portal 进编辑器根（可嵌入：浮层不逃逸到宿主 body）；Provider 外 fallback document.body
  const portalContainer = usePortalContainer();

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleShow = useCallback(() => {
    clearTimer();
    timerRef.current = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
  }, [clearTimer]);

  const hide = useCallback(() => {
    clearTimer();
    setVisible(false);
    setPos(null);
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  // 显示后同步测量并定位（useLayoutEffect 保证绘制前完成，无闪烁）
  useLayoutEffect(() => {
    if (!visible) return;
    const trigger = triggerRef.current?.getBoundingClientRect();
    const tip = tipRef.current?.getBoundingClientRect();
    if (!trigger || !tip) return;
    const next = computePosition(trigger, tip, side);
    setPos((prev) => (prev && prev.x === next.x && prev.y === next.y ? prev : next));
  }, [visible, side, label]);

  return (
    <TooltipOpenContext.Provider value={visible}>
      <span
        ref={triggerRef}
        className={className ? `inline-flex ${className}` : 'inline-flex'}
        onMouseEnter={scheduleShow}
        onMouseLeave={hide}
        onFocus={scheduleShow}
        onBlur={hide}
      >
        {children}
      </span>
      {visible &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            className="pointer-events-none fixed z-50 rounded-s border border-line bg-overlay px-2 py-1 text-caption whitespace-nowrap text-primary shadow-2"
            style={{
              left: pos?.x ?? 0,
              top: pos?.y ?? 0,
              visibility: pos ? 'visible' : 'hidden',
            }}
          >
            {label}
          </div>,
          portalContainer ?? document.body,
        )}
    </TooltipOpenContext.Provider>
  );
}
