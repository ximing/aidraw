import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ShapeDef } from '../core/shapes/types';
import { listShapes } from '../core/shapes/registry';
import '../core/shapes/basic'; // 副作用导入：保证内置形状已注册
import '../core/shapes/flow';
import { ShapeGlyph } from '../canvas/ShapeGlyph';
import { SectionTitle } from './primitives/Panel';
import { Tooltip } from './primitives/Tooltip';

const EXPANDED_WIDTH = 240;

function ShapeThumb({ def }: { def: ShapeDef }) {
  const common = { fill: 'var(--canvas-bg)', stroke: 'var(--sidebar-text)', strokeWidth: 1.5 };
  return (
    <svg width="32" height="24" viewBox="0 0 32 24" aria-hidden>
      <ShapeGlyph spec={def.icon()} {...common} />
    </svg>
  );
}

function handleDragStart(e: React.DragEvent, type: string) {
  e.dataTransfer.setData('application/x-aidraw-shape', type);
  e.dataTransfer.effectAllowed = 'copy';
}

/** 基础组：缩略图 + label 的纵向列表项 */
function ListItem({ def }: { def: ShapeDef }) {
  return (
    <div
      data-shape-type={def.type}
      draggable
      onDragStart={(e) => handleDragStart(e, def.type)}
      className="flex cursor-grab items-center gap-2 rounded-[var(--radius-l)] px-2 py-1.5 text-sm transition-colors duration-100 hover:bg-[var(--sidebar-hover)]"
      style={{ border: '1px solid var(--sidebar-border)' }}
    >
      <ShapeThumb def={def} />
      <span>{def.label}</span>
    </div>
  );
}

/** 流程图组：仅 icon 的网格项，label 走 Tooltip（v0.6 M4 自原生 title 迁移） */
function IconItem({ def }: { def: ShapeDef }) {
  return (
    // Tooltip 触发器是 inline-flex span，网格单元内须 w-full 撑满保持布局不变
    <Tooltip label={def.label}>
      <div
        data-shape-type={def.type}
        draggable
        onDragStart={(e) => handleDragStart(e, def.type)}
        className="flex w-full cursor-grab items-center justify-center rounded-[var(--radius-l)] p-1.5 transition-colors duration-100 hover:bg-[var(--sidebar-hover)]"
        style={{ border: '1px solid var(--sidebar-border)' }}
      >
        <ShapeThumb def={def} />
      </div>
    </Tooltip>
  );
}

export interface ShapeLibraryProps {
  /** 整体折叠：宽度 → 0（App 持有状态，画布随之变宽） */
  collapsed?: boolean;
}

export function ShapeLibrary({ collapsed = false }: ShapeLibraryProps) {
  const groups = new Map<string, ShapeDef[]>();
  for (const def of listShapes()) {
    // image 仅经 文件选择/粘贴/拖入 创建（带 dataUrl）；不出现在形状库，避免拖出无图空白节点
    if (def.type === 'image') continue;
    const defs = groups.get(def.group) ?? [];
    defs.push(def);
    groups.set(def.group, defs);
  }

  // 分组折叠：key 为组名，默认全部展开（仅记录被收起的组）
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());
  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  return (
    <aside
      data-testid="shape-library"
      className="flex h-full min-w-0 shrink-0 flex-col gap-1 overflow-hidden border-r"
      style={{
        width: collapsed ? 0 : EXPANDED_WIDTH,
        borderRightWidth: collapsed ? 0 : 1,
        background: 'var(--sidebar-bg)',
        borderColor: 'var(--panel-border)',
        color: 'var(--sidebar-text)',
        transition: 'width var(--anim-med) ease',
      }}
    >
      <div className="flex min-h-0 w-[240px] flex-1 flex-col gap-1 overflow-y-auto p-2">
        <SectionTitle>形状库</SectionTitle>
        {[...groups].map(([group, defs]) => {
          const groupCollapsed = collapsedGroups.has(group);
          return (
            <div key={group} className="flex flex-col gap-1">
              <button
                type="button"
                data-testid={`shape-group-toggle-${group}`}
                aria-expanded={!groupCollapsed}
                onClick={() => toggleGroup(group)}
                className="flex cursor-pointer items-center gap-1 rounded-[var(--radius-s)] px-1 py-0.5 transition-colors duration-100 hover:bg-[var(--sidebar-hover)]"
              >
                {groupCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <span
                  className="font-medium uppercase"
                  style={{ fontSize: 11, letterSpacing: '0.5px', color: 'var(--text-secondary)' }}
                >
                  {group}
                </span>
              </button>
              {!groupCollapsed &&
                (group === '流程图' ? (
                  <div className="grid grid-cols-3 gap-1">
                    {defs.map((def) => (
                      <IconItem key={def.type} def={def} />
                    ))}
                  </div>
                ) : (
                  defs.map((def) => <ListItem key={def.type} def={def} />)
                ))}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
