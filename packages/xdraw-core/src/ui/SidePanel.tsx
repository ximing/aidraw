import { useState } from 'react';
import { ShapeLibrary } from './ShapeLibrary';
import { LayerPanel } from './LayerPanel';

const EXPANDED_WIDTH = 240;

type SideTab = 'shapes' | 'layers';

export interface SidePanelProps {
  /** 整体折叠：宽度 → 0（App 持有状态，画布随之变宽；ToolRail 折叠语义不变） */
  collapsed?: boolean;
}

function SideTabButton({
  active,
  testid,
  label,
  onClick,
}: {
  active: boolean;
  testid: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-testid={testid}
      onClick={onClick}
      className={`relative flex h-full cursor-pointer items-center text-body outline-none focus-visible:shadow-focus ${
        active ? 'font-medium text-primary' : 'text-secondary hover:text-primary'
      }`}
    >
      {label}
      {active && (
        <span aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 bg-primary" />
      )}
    </button>
  );
}

/**
 * 左侧栏：顶部「形状/图层」tab（组件本地状态，无跨组件消费需求）+ 两页内容。
 * 外壳 token 与原形状库 aside 一致；内层固定 240px 宽度供折叠动画收缩。
 */
export function SidePanel({ collapsed = false }: SidePanelProps) {
  const [tab, setTab] = useState<SideTab>('shapes');
  return (
    <aside
      data-testid="side-panel"
      className="flex h-full min-w-0 shrink-0 flex-col overflow-hidden"
      style={{
        width: collapsed ? 0 : EXPANDED_WIDTH,
        background: 'var(--bg-sidebar)',
        color: 'var(--text-primary)',
        boxShadow: 'inset -1px 0 0 var(--border-default)',
        transition: 'width var(--dur-med) var(--ease-in-out)',
      }}
    >
      <div className="flex h-full w-[240px] flex-col">
        {/* 与顶栏同高，底边是同一条横线；当前 tab 把这条线加粗成墨线 */}
        <div role="tablist" className="flex h-12 shrink-0 items-stretch gap-4 border-b border-line px-4">
          <SideTabButton
            active={tab === 'shapes'}
            testid="side-tab-shapes"
            label="形状"
            onClick={() => setTab('shapes')}
          />
          <SideTabButton
            active={tab === 'layers'}
            testid="side-tab-layers"
            label="图层"
            onClick={() => setTab('layers')}
          />
        </div>
        {tab === 'shapes' ? <ShapeLibrary /> : <LayerPanel />}
      </div>
    </aside>
  );
}
