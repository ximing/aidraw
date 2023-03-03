import type { ShapeDef } from '../core/shapes/types';
import { listShapes } from '../core/shapes/registry';
import '../core/shapes/basic'; // 副作用导入：保证内置形状已注册
import '../core/shapes/flow';
import { ShapeGlyph } from '../canvas/ShapeGlyph';

function ShapeThumb({ def }: { def: ShapeDef }) {
  const common = { fill: 'var(--canvas-bg)', stroke: 'var(--text)', strokeWidth: 1.5 };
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
      className="flex cursor-grab items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--hover-bg)]"
      style={{ border: '1px solid var(--panel-border)' }}
    >
      <ShapeThumb def={def} />
      <span>{def.label}</span>
    </div>
  );
}

/** 流程图组：仅 icon 的网格项，label 走 title tooltip */
function IconItem({ def }: { def: ShapeDef }) {
  return (
    <div
      data-shape-type={def.type}
      draggable
      title={def.label}
      onDragStart={(e) => handleDragStart(e, def.type)}
      className="flex cursor-grab items-center justify-center rounded-lg p-1.5 hover:bg-[var(--hover-bg)]"
      style={{ border: '1px solid var(--panel-border)' }}
    >
      <ShapeThumb def={def} />
    </div>
  );
}

export function ShapeLibrary() {
  const groups = new Map<string, ShapeDef[]>();
  for (const def of listShapes()) {
    // image 仅经 文件选择/粘贴/拖入 创建（带 dataUrl）；不出现在形状库，避免拖出无图空白节点
    if (def.type === 'image') continue;
    const defs = groups.get(def.group) ?? [];
    defs.push(def);
    groups.set(def.group, defs);
  }
  return (
    <aside
      className="flex h-full w-[240px] flex-col gap-1 overflow-y-auto border-r p-2"
      style={{ background: 'var(--panel-bg)', borderColor: 'var(--panel-border)', color: 'var(--text)' }}
    >
      <div className="mb-1 px-1 text-xs font-medium opacity-70">形状库</div>
      {[...groups].map(([group, defs]) => (
        <div key={group} className="flex flex-col gap-1">
          <div className="px-1 text-xs opacity-70">{group}</div>
          {group === '流程图' ? (
            <div className="grid grid-cols-3 gap-1">
              {defs.map((def) => (
                <IconItem key={def.type} def={def} />
              ))}
            </div>
          ) : (
            defs.map((def) => <ListItem key={def.type} def={def} />)
          )}
        </div>
      ))}
    </aside>
  );
}
