import type { ReactNode } from 'react';

/**
 * 面板容器：与 PropertiesPanel 外壳同款 token（--panel-bg/--panel-border/--text）。
 * className 供调用方覆盖宽度/边框方向等。
 */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <aside
      className={`flex h-full w-[260px] flex-col border-l${className ? ` ${className}` : ''}`}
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
