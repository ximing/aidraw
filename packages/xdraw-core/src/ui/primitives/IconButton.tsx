import { useContext, type ReactNode } from 'react';
import { Tooltip, type TooltipSide } from './Tooltip';
import { TooltipOpenContext } from './tooltipContext';

export interface IconButtonProps {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  /** toggle 语义：传入（含 false）即输出 aria-pressed；不传 = 纯动作按钮，不输出 */
  active?: boolean;
  /** 纯视觉高亮（与 aria 解耦）：菜单触发器等非 toggle 按钮的打开态反馈，不输出 aria-pressed */
  visualActive?: boolean;
  /** 菜单/弹窗触发器语义：透传 aria-haspopup */
  haspopup?: 'menu' | 'dialog' | 'true';
  /** 配合 haspopup：透传 aria-expanded（不传则不输出） */
  expanded?: boolean;
  size?: 'sm' | 'md' | 'lg';
  testid?: string;
  title?: string;
  tooltipSide?: TooltipSide;
}

const SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-6 h-6', // 24×24（紧凑工具条，如 StyleToolbar）
  md: 'w-7 h-7', // 28×28
  lg: 'w-8 h-8', // 32×32
};

/**
 * 全 app 统一的图标按钮：内建 Tooltip（hover 400ms 显示 label）。
 * 样式全走设计 token（规范 §6.2）：默认 icon `--icon-default`，hover 底 `--bg-hover` + icon 提亮 `--text-primary`，
 * pressed `--bg-pressed`，selected `--accent-bg` + `--accent`（工具栏唯一允许的 accent 常驻），
 * focus-visible `--shadow-focus`，disabled opacity .4；过渡 `--dur-fast`。
 * 原生 `title`（默认取 label）作为降级；tooltip 打开时移除以避免双提示。
 */
export function IconButton({
  icon,
  label,
  onClick,
  disabled = false,
  active,
  visualActive,
  haspopup,
  expanded,
  size = 'md',
  testid,
  title,
  tooltipSide,
}: IconButtonProps) {
  const tooltipOpen = useContext(TooltipOpenContext);

  const className = [
    'inline-flex items-center justify-center rounded-m',
    'transition-colors duration-[var(--dur-fast)]',
    // 自定义 focus-visible 环（--focus-ring），outline-none 避免与默认焦点框叠加
    'outline-none focus-visible:shadow-focus',
    SIZE_CLASS[size],
    // 视觉层级：属性 active（accent-bg）> :active 按压（--bg-pressed）> hover
    // 图标色（规范 §6.2）：默认 --icon-default(n9)，hover 提亮 --text-primary；selected 常亮 --accent
    active === true || visualActive === true
      ? 'bg-accent-bg text-accent'
      : 'text-icon hover:bg-hover hover:text-primary enabled:active:bg-pressed',
    disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer',
  ].join(' ');

  return (
    <Tooltip label={label} side={tooltipSide}>
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-pressed={active === undefined ? undefined : active}
        aria-haspopup={haspopup}
        aria-expanded={expanded}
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
