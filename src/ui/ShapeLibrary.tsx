import type { ShapeType } from '../core/model/types';

const SHAPES: { type: ShapeType; label: string }[] = [
  { type: 'rect', label: '矩形' },
  { type: 'ellipse', label: '椭圆' },
  { type: 'diamond', label: '菱形' },
  { type: 'text', label: '文本' },
];

function ShapeThumb({ type }: { type: ShapeType }) {
  const common = { fill: 'var(--canvas-bg)', stroke: 'var(--text)', strokeWidth: 1.5 };
  return (
    <svg width="32" height="24" viewBox="0 0 32 24" aria-hidden>
      {type === 'rect' && <rect x="4" y="3" width="24" height="18" rx="1" {...common} />}
      {type === 'ellipse' && <ellipse cx="16" cy="12" rx="12" ry="9" {...common} />}
      {type === 'diamond' && <polygon points="16,2 29,12 16,22 3,12" {...common} />}
      {type === 'text' && (
        <text x="16" y="17" textAnchor="middle" fontSize="14" fill="var(--text)">
          T
        </text>
      )}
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
      {SHAPES.map(({ type, label }) => (
        <div
          key={type}
          data-shape-type={type}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-aidraw-shape', type);
            e.dataTransfer.effectAllowed = 'copy';
          }}
          className="flex cursor-grab items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--hover-bg)]"
          style={{ border: '1px solid var(--panel-border)' }}
        >
          <ShapeThumb type={type} />
          <span>{label}</span>
        </div>
      ))}
    </aside>
  );
}
