import { useState, type ChangeEvent, type FocusEvent } from 'react';
import { inputClass } from './shared';
import { useTransientProps } from './useTransientProps';

// 仅接受 #rrggbb：文档色值规范格式
const HEX6 = /^#[0-9a-fA-F]{6}$/;
const colorValue = (v: string) => (HEX6.test(v) ? v : '#ffffff');

/**
 * 颜色字段（原 ColorInput 重建）：色块 + hex 文本输入。
 * - 色块：28×--control-h，点击弹出原生取色器（透明 input[type=color] 覆盖其上）
 * - hex 输入：#rrggbb 校验，合法即乐观提交；非法只进草稿、blur 回滚不提交
 */
export function ColorField({ value, onValue }: { value: string; onValue: (v: string) => void }) {
  const transientProps = useTransientProps();
  // hex 文本框草稿：非法输入只进草稿不提交，blur 时回滚为现值
  const [draft, setDraft] = useState<string | null>(null);

  const commitDraft = (e: FocusEvent) => {
    if (draft !== null) {
      if (HEX6.test(draft) && draft.toLowerCase() !== value.toLowerCase()) {
        onValue(draft.toLowerCase());
      }
      setDraft(null);
    }
    transientProps.onBlur(e); // 收 transient 段
  };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {/* 色块：input[type=color] 透明覆盖，点击即弹原生取色器 */}
      <span
        className="relative h-[var(--control-h)] w-7 shrink-0 overflow-hidden rounded-[var(--radius-s)] border border-[var(--input-border)]"
        style={{ background: colorValue(value) }}
      >
        <input
          type="color"
          aria-label="选择颜色"
          value={colorValue(value)}
          {...transientProps}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onValue(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </span>
      <input
        type="text"
        spellCheck={false}
        aria-label="颜色 hex 值"
        value={draft ?? value}
        onFocus={transientProps.onFocus}
        onPointerDown={transientProps.onPointerDown}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const s = e.target.value;
          setDraft(s);
          if (HEX6.test(s)) onValue(s.toLowerCase()); // 合法即乐观提交，回显始终用草稿
        }}
        onBlur={commitDraft}
        className={inputClass}
      />
    </div>
  );
}
