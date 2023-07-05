import type { ReactNode } from 'react';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';
export type ButtonSize = 's' | 'm' | 'l';

export interface ButtonProps {
  /** 默认 secondary（规范 §6.1 矩阵） */
  variant?: ButtonVariant;
  /** 默认 m（28px 高） */
  size?: ButtonSize;
  /** 前置图标（统一 16px 渲染） */
  icon?: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
  testid?: string;
  type?: 'button' | 'submit';
  /** 占满父容器宽（属性面板整行入口等场景） */
  full?: boolean;
}

// 变体 × 状态矩阵（规范 §6.1）：hover 走 --bg-hover/accent-hover，pressed 仅在 enabled 时生效
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: cx(
    'bg-accent text-accent-contrast',
    'hover:bg-accent-hover enabled:active:bg-accent-pressed',
    'focus-visible:shadow-focus',
  ),
  secondary: cx(
    'border border-line-strong bg-panel text-primary',
    'hover:border-line-hover hover:bg-hover enabled:active:bg-pressed',
    'focus-visible:shadow-focus',
  ),
  ghost: cx(
    'text-primary',
    'hover:bg-hover enabled:active:bg-pressed',
    'focus-visible:shadow-focus',
  ),
  danger: cx(
    'bg-danger text-accent-contrast',
    'hover:bg-danger-hover enabled:active:bg-danger-pressed',
    'focus-visible:shadow-focus-danger',
  ),
  'danger-ghost': cx(
    'text-danger',
    'hover:bg-danger-bg enabled:active:bg-danger-bg-strong',
    'focus-visible:shadow-focus-danger',
  ),
};

// 尺寸（规范 §6.1）：s 24 / m 28 / l 32，字号随档（l 升 13px 字档），字重均 500
const SIZE_CLASS: Record<ButtonSize, string> = {
  s: 'h-control-s px-2 text-body',
  m: 'h-control-m px-3 text-body',
  l: 'h-control-l px-4 text-title',
};

/**
 * 文字按钮原语（v0.8 M4，规范 §6.1）：5 variant × 3 size × 5 态。
 * 样式全走设计 token；disabled = opacity .4 + 禁止点击（onClick 直接不挂）。
 * 纪律：同一工具栏/对话框内 primary ≤1；不可逆操作优先 danger-ghost 而非 danger。
 */
export function Button({
  variant = 'secondary',
  size = 'm',
  icon,
  disabled = false,
  onClick,
  children,
  testid,
  type = 'button',
  full = false,
}: ButtonProps) {
  return (
    <button
      type={type}
      data-testid={testid}
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={cx(
        'inline-flex cursor-pointer select-none items-center justify-center gap-1.5 rounded-m font-medium outline-none',
        'transition-colors duration-[var(--dur-fast)]',
        'disabled:cursor-not-allowed disabled:opacity-40',
        full && 'w-full',
        VARIANT_CLASS[variant],
        SIZE_CLASS[size],
      )}
    >
      {icon !== undefined && (
        <span aria-hidden className="inline-flex size-4 shrink-0 items-center justify-center [&_svg]:size-4">
          {icon}
        </span>
      )}
      {children}
    </button>
  );
}
