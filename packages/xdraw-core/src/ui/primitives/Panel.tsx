import type { ReactNode } from 'react';

/**
 * 面板容器：与 PropertiesPanel 外壳同款 token（--panel-bg/--panel-border/--text）。
 * className 供调用方覆盖宽度/边框方向等。
 */
export function Panel({ children, className, testid }: { children: ReactNode; className?: string; testid?: string }) {
  return (
    <aside
      data-testid={testid}
      className={`flex h-full w-[260px] flex-col overflow-y-auto border-l${className ? ` ${className}` : ''}`}
      style={{ background: 'var(--panel-bg)', borderColor: 'var(--panel-border)', color: 'var(--text)' }}
    >
      {children}
    </aside>
  );
}

/** 分区标题：11px 大写、--text-secondary、letter-spacing 0.5px */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div
      className="px-3 pb-1 pt-2 font-medium uppercase"
      style={{ fontSize: 11, letterSpacing: '0.5px', color: 'var(--text-secondary)' }}
    >
      {children}
    </div>
  );
}

/** 分区间分隔线：1px --panel-border；Panel 本体无横向 padding（行内边距在 Row px-3），故天然拉通全宽 */
export function SectionDivider() {
  return (
    <div role="separator" className="my-1 h-px w-full" style={{ background: 'var(--panel-border)' }} />
  );
}
