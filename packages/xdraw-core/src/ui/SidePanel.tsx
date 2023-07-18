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
      className="cursor-pointer px-2 pb-1 pt-1.5 text-body transition-colors duration-[var(--dur-fast)]"
      style={{
        color: active ? 'var(--accent)' : 'var(--text-secondary)',
        borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
        fontWeight: active ? 500 : 400,
      }}
    >
      {label}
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
      className="flex h-full min-w-0 shrink-0 flex-col overflow-hidden border-r"
      style={{
        width: collapsed ? 0 : EXPANDED_WIDTH,
        borderRightWidth: collapsed ? 0 : 1,
        background: 'var(--bg-sidebar)',
        borderColor: 'var(--border-default)',
        color: 'var(--text-primary)',
        transition: 'width var(--dur-med) var(--ease-in-out)',
      }}
    >
      <div className="flex h-full w-[240px] flex-col">
        <div
          role="tablist"
          className="flex shrink-0 gap-1 px-2"
          style={{ borderBottom: '1px solid var(--border-default)' }}
        >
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
