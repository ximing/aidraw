import type { ChangeEvent } from 'react';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  testid?: string;
}

/**
 * 勾选框（v0.6 M2 新增 primitive；调用点替换在 M3）。
 * 原生 input 视觉隐藏（sr-only + peer），方框为同级 span：
 * 14px 方框、radius-s、--input-border 描边；checked 时 --accent 底 + 白色对勾；
 * focus-visible 环与输入体系一致（peer-focus-visible 转发）。
 */
export function Checkbox({ checked, onChange, disabled = false, label, testid }: CheckboxProps) {
  return (
    <label
      className={`inline-flex items-center gap-1.5 ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        data-testid={testid}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className={[
          'flex h-3.5 w-3.5 items-center justify-center rounded-[var(--radius-s)]',
          'border border-[var(--input-border)] bg-[var(--control-bg)]',
          'transition-[border-color,background-color,box-shadow] duration-[var(--anim-fast)]',
          'peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)]',
          'peer-focus-visible:border-[var(--accent)] peer-focus-visible:shadow-[0_0_0_2px_var(--focus-ring)]',
        ].join(' ')}
      >
        {checked && (
          <svg viewBox="0 0 10 8" className="h-2 w-2.5" fill="none">
            <path
              d="M1 4 3.5 6.5 9 1"
              stroke="var(--accent-text)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      {label !== undefined && <span className="text-xs text-[var(--text)]">{label}</span>}
    </label>
  );
}
