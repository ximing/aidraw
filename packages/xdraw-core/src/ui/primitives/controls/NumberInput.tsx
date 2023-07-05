import { useState, type ChangeEvent, type ReactNode } from 'react';
import { useEditorStoreApi } from '../../../editor/context';
import { inputClass } from './shared';

/**
 * 数字输入：草稿态编辑（blur/Enter 提交），非法值回滚；视觉走共享输入样式。
 * prefix（M3 新增）：Figma 式轴标识（X/Y/W/H 小字母或图标），绝对定位在输入框内左侧，
 * 此时输入左 padding 加大让位；ariaLabel 供无障碍与测试锚点。
 */
export function NumberInput({
  value,
  onValue,
  prefix,
  ariaLabel,
}: {
  value: number;
  onValue: (n: number) => void;
  prefix?: ReactNode;
  ariaLabel?: string;
}) {
  const api = useEditorStoreApi();
  const begin = () => api.getState().beginTransient('修改属性');
  const end = () => api.getState().endTransient();
  // 本地草稿态：编辑期间回显草稿，避免受控回弹吞掉小数点/负号/清空
  const [draft, setDraft] = useState<string | null>(null);

  const parse = (s: string): number | null => {
    if (s.trim() === '') return null;
    const n = Number(s);
    // 拒绝 NaN 与 ±Infinity（如 'Infinity'/'1e999'）：非有限值入档后 importJSON 会拒绝整个文档
    return Number.isFinite(n) ? n : null;
  };

  const commit = () => {
    if (draft !== null) {
      const n = parse(draft);
      if (n !== null && n !== value) onValue(n); // 非法草稿回滚为 store 值
      setDraft(null);
    }
    end();
  };

  const input = (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={draft ?? String(value)}
      onPointerDown={() => begin()}
      onFocus={() => {
        begin();
        setDraft(String(value));
      }}
      onChange={(e: ChangeEvent<HTMLInputElement>) => {
        const s = e.target.value;
        setDraft(s);
        const n = parse(s);
        if (n !== null) onValue(n); // 草稿合法时乐观 dispatch，回显始终用草稿
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit();
          e.currentTarget.blur();
        }
      }}
      className={prefix ? `${inputClass} pl-[18px] tabular-nums` : `${inputClass} tabular-nums`}
    />
  );

  if (!prefix) return input;
  return (
    <div className="relative min-w-0 flex-1">
      <span
        aria-hidden
        className="pointer-events-none absolute left-1.5 top-1/2 flex -translate-y-1/2 items-center text-caption text-secondary"
      >
        {prefix}
      </span>
      {input}
    </div>
  );
}
