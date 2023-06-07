import type { ReactNode } from 'react';

/** 属性行：左 label（w-10，11px --text-secondary）+ 右控件区 */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1">
      <span className="w-10 shrink-0 text-[11px] text-[var(--text-secondary)]">{label}</span>
      <div className="flex flex-1 items-center gap-1">{children}</div>
    </div>
  );
}
