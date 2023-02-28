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

export function ShapeLibrary() {
  return (
    <aside
      className="flex h-full w-[240px] flex-col gap-1 border-r p-2"
      style={{ background: 'var(--panel-bg)', borderColor: 'var(--panel-border)', color: 'var(--text)' }}
    >
      <div className="mb-1 px-1 text-xs font-medium opacity-70">形状库</div>
      {listShapes().map((def) => (
        <div
          key={def.type}
          data-shape-type={def.type}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-aidraw-shape', def.type);
            e.dataTransfer.effectAllowed = 'copy';
          }}
          className="flex cursor-grab items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--hover-bg)]"
          style={{ border: '1px solid var(--panel-border)' }}
        >
          <ShapeThumb def={def} />
          <span>{def.label}</span>
        </div>
      ))}
    </aside>
  );
}
