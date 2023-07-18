import { useEffect, useRef, useState } from 'react';

export interface InlineRenameInputProps {
  /** 初值；进入重命名时由父级 key/remount 重置 draft */
  initialValue: string;
  testid: string;
  /** blur / Enter 提交（draft 原样上交，空名/未修改判定归调用方） */
  onCommit: (name: string) => void;
  /** Esc 取消（不产生任何变更） */
  onCancel: () => void;
  /** 输入框宽度等 class 覆盖（PageTabs 固定宽 w-24，图层面板 flex-1） */
  inputClassName?: string;
}

/**
 * 行内重命名输入框：自动 focus+select；Enter/blur 提交、Esc 取消（doneRef 防多路径重复触发）；
 * CJK IME 组合中 Enter/Esc 归属输入法，不提交/取消。PageTabs 与图层面板共用。
 */
export function InlineRenameInput({
  initialValue,
  testid,
  onCommit,
  onCancel,
  inputClassName = 'w-24',
}: InlineRenameInputProps) {
  const [draft, setDraft] = useState(initialValue);
  const ref = useRef<HTMLInputElement>(null);
  // done：已提交或已取消，防止 Enter/blur 多路径重复触发
  const doneRef = useRef(false);

  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCommit(draft);
  };
  const cancel = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCancel();
  };

  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, []);

  return (
    <div className="my-1 flex items-center rounded-lg px-1" style={{ border: '1px solid var(--accent)' }}>
      <input
        ref={ref}
        data-testid={testid}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation(); // 避免触发全局快捷键
          // CJK IME 组合中 Enter/Escape 归属于输入法，不得提交/取消
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
          }
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        className={`${inputClassName} bg-transparent px-1 text-body`}
        style={{ color: 'var(--text-primary)', outline: 'none' }}
      />
    </div>
  );
}
