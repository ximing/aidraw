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
 * 图标分段按钮组（规范 §6.6，v0.8 M4 改为 Figma 式浮起选中）。
 * 容器：h28 下沉轨道底（--bg-track）+ radius-m + padding 2；无段间分隔线。
 * 选项：radius-s + 12px/500 次要文字；选中项浮起 = bg-panel + shadow-1 + 主文字。
 * 过渡 100ms（bg + shadow + color）；无 overflow 裁剪，焦点环用外层 --shadow-focus。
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
        'inline-flex h-control-m items-center rounded-m bg-track p-0.5',
        disabled ? 'opacity-50' : '',
      ].join(' ')}
    >
      {options.map((o) => {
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
              'flex h-full items-center justify-center rounded-s px-2 outline-none',
              'font-medium text-body',
              'transition-[background-color,box-shadow,color] duration-[var(--dur-fast)]',
              selected
                ? 'bg-panel text-primary shadow-1'
                : 'text-secondary hover:bg-hover',
              disabled ? 'cursor-not-allowed' : 'cursor-pointer',
              'focus-visible:shadow-focus',
            ].join(' ')}
          >
            {o.icon}
          </button>
        );
      })}
    </div>
  );
}
