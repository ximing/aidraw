import type { ReactNode } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  icon: ReactNode;
  /** tooltip（title）与 aria-label 用 */
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  testid?: string;
}

/**
 * 图标分段按钮组（v0.6 M2 新增 primitive；调用点替换在 M3）。
 * 整体 1px --input-border 外框 + radius-s，段间 1px 分隔；每段高 --control-h。
 * 选中段：--accent-muted 底 + --accent 文字；未选中 hover --hover-bg。
 * 焦点环用 inset 阴影（容器 overflow-hidden，外发光会被裁掉）。
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  testid,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      data-testid={testid}
      className={[
        'inline-flex items-stretch overflow-hidden rounded-s',
        'border border-line-strong bg-control',
        disabled ? 'opacity-50' : '',
      ].join(' ')}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            title={o.label}
            aria-label={o.label}
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={[
              'flex h-control-m items-center justify-center px-2 outline-none',
              'transition-colors duration-[var(--dur-fast)]',
              i > 0 ? 'border-l border-line-strong' : '',
              selected
                ? 'bg-accent-bg text-accent'
                : 'text-primary hover:bg-hover',
              disabled ? 'cursor-not-allowed' : 'cursor-pointer',
              'focus-visible:shadow-[inset_0_0_0_2px_var(--ring-focus)]',
            ].join(' ')}
          >
            {o.icon}
          </button>
        );
      })}
    </div>
  );
}
