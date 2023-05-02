import { useState, type ChangeEvent, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { useEditorStoreApi } from '../../editor/context';

// 自 PropertiesPanel.tsx 逐字收编（行为零变更）；Row 的 label 宽度 w-8 → w-10（两字中文对齐）
// transient 段开关：focus/pointerdown 开段、blur 提交；api 取自所在 EditorProvider
// oxlint-disable-next-line react/only-export-components -- 共享 transient 事件 props 的 hook 出口
export function useTransientProps() {
  const api = useEditorStoreApi();
  return {
    onFocus: (_e: FocusEvent) => api.getState().beginTransient('修改属性'),
    onPointerDown: (_e: PointerEvent) => api.getState().beginTransient('修改属性'),
    onBlur: (_e: FocusEvent) => api.getState().endTransient(),
  };
}

export const inputClass = 'w-full min-w-0 rounded-lg px-1 py-0.5 text-xs outline-none';
// oxlint-disable-next-line react/only-export-components -- 与 inputClass 同为共享样式常量
export const inputStyle = { background: 'transparent', color: 'var(--text)' };

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1">
      <span className="w-10 shrink-0 text-xs opacity-70">{label}</span>
      <div className="flex flex-1 items-center gap-1">{children}</div>
    </div>
  );
}

export function NumberInput({ value, onValue }: { value: number; onValue: (n: number) => void }) {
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

  return (
    <input
      type="text"
      inputMode="decimal"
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
      className={inputClass}
      style={inputStyle}
    />
  );
}

const colorValue = (v: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : '#ffffff');

export function ColorInput({ value, onValue }: { value: string; onValue: (v: string) => void }) {
  const transientProps = useTransientProps();
  return (
    <input
      type="color"
      value={colorValue(value)}
      {...transientProps}
      onChange={(e: ChangeEvent<HTMLInputElement>) => onValue(e.target.value)}
      className="h-6 w-10 cursor-pointer border-0 p-0"
      style={{ background: 'transparent' }}
    />
  );
}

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
    <select
      value={value}
      {...transientProps}
      onChange={(e: ChangeEvent<HTMLSelectElement>) => onValue(e.target.value as T)}
      className={inputClass}
      style={inputStyle}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
