import type { ReactNode } from 'react';

/**
 * 面板容器：与 PropertiesPanel 外壳同款 token（--bg-panel/--border-default/--text-primary）。
 * className 供调用方覆盖宽度/边框方向等。
 */
export function Panel({ children, className, testid }: { children: ReactNode; className?: string; testid?: string }) {
  return (
    <aside
      data-testid={testid}
      className={`flex h-full w-[272px] shrink-0 flex-col overflow-y-auto border-l${className ? ` ${className}` : ''}`}
      style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}
    >
      {children}
    </aside>
  );
}

/** 分区标题：caption 档（11px/16px/+0.02em）500、--text-secondary，不大写（v0.8 §2 Figma 风格） */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="px-3 pb-1 pt-3 text-caption font-medium text-secondary">
      {children}
    </div>
  );
}

/** 分区间分隔线：1px --border-default；Panel 本体无横向 padding（行内边距在 Row px-3），故天然拉通全宽 */
export function SectionDivider() {
  return (
    <div role="separator" className="my-1 h-px w-full" style={{ background: 'var(--border-default)' }} />
  );
}
