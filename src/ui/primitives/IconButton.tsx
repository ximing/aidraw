import { useContext, type ReactNode } from 'react';
import { Tooltip, type TooltipSide } from './Tooltip';
import { TooltipOpenContext } from './tooltipContext';

export interface IconButtonProps {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  size?: 'md' | 'lg';
  testid?: string;
  title?: string;
  tooltipSide?: TooltipSide;
}

const SIZE_CLASS: Record<'md' | 'lg', string> = {
  md: 'w-7 h-7', // 28×28
  lg: 'w-8 h-8', // 32×32
};

/**
 * 全 app 统一的图标按钮：内建 Tooltip（hover 400ms 显示 label）。
 * 样式全走设计 token：`--radius-m`、hover `--hover-bg`、active `--sidebar-active`。
 * 原生 `title`（默认取 label）作为降级；tooltip 打开时移除以避免双提示。
 */
export function IconButton({
  icon,
  label,
  onClick,
  disabled = false,
  active = false,
  size = 'md',
  testid,
  title,
  tooltipSide,
}: IconButtonProps) {
  const tooltipOpen = useContext(TooltipOpenContext);

  const className = [
    'inline-flex items-center justify-center rounded-[var(--radius-m)]',
    'transition-colors duration-[var(--anim-fast)]',
    SIZE_CLASS[size],
    active ? 'bg-[var(--sidebar-active)]' : 'hover:bg-[var(--hover-bg)]',
    disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer',
  ].join(' ');

  return (
    <Tooltip label={label} side={tooltipSide}>
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-pressed={active}
        data-testid={testid}
        disabled={disabled}
        title={tooltipOpen ? undefined : (title ?? label)}
        onClick={disabled ? undefined : onClick}
      >
        {icon}
      </button>
    </Tooltip>
  );
}
