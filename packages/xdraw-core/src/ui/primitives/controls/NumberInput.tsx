import { useState, type ChangeEvent } from 'react';
import { useEditorStoreApi } from '../../../editor/context';
import { inputClass } from './shared';

/** 数字输入：草稿态编辑（blur/Enter 提交），非法值回滚；视觉走共享输入样式 */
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
    />
  );
}
