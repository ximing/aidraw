import type { ChangeEvent } from 'react';
import { inputClass } from './shared';
import { useTransientProps } from './useTransientProps';

/**
 * 下拉选择：共享输入样式 + appearance-none + 自定义 chevron（currentColor，随主题）。
 */
export function SelectRow<T extends string>({
  value,
  options,
  onValue,
}: {
  value: T;
  options: { value: T; label: string }[];
  onValue: (v: T) => void;
}) {
  const transientProps = useTransientProps();
  return (
    <div className="relative min-w-0 flex-1">
      <select
        value={value}
        {...transientProps}
        onChange={(e: ChangeEvent<HTMLSelectElement>) => onValue(e.target.value as T)}
        className={`${inputClass} appearance-none pr-6`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {/* 自定义下拉箭头：替代原生外观，亮暗主题一致 */}
      <svg
        aria-hidden
        viewBox="0 0 12 12"
        className="pointer-events-none absolute right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--text-secondary)]"
        fill="none"
      >
        <path d="M3 4.5 6 7.5 9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
