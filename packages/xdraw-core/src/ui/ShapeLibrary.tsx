import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ShapeDef } from '../core/shapes/types';
import type { ShapeNode } from '../core/model/types';
import { listShapes } from '../core/shapes/registry';
import '../core/shapes/basic'; // 副作用导入：保证内置形状已注册
import '../core/shapes/flow';
import { ShapeGlyph } from '../canvas/ShapeGlyph';
import { ghostScreenBox } from '../canvas/placement';
import { getInstanceRoot } from '../editor/activeInstance';
import { useEditorStore, useEditorStoreApi, usePortalContainer } from '../editor/context';
import { Tooltip } from './primitives/Tooltip';

function ShapeThumb({ def }: { def: ShapeDef }) {
  const common = { fill: 'var(--bg-panel)', stroke: 'currentColor', strokeWidth: 1.5 };
  return (
    <svg width="36" height="27" viewBox="0 0 32 24" aria-hidden>
      <ShapeGlyph spec={def.icon()} {...common} />
    </svg>
  );
}

/**
 * 拖拽幽灵：屏幕尺寸 = 默认宽高 × 缩放，和投放后的节点一样大。
 * 指针在画布上时左上角与 onDrop 的网格吸附落点重合。
 */
function DragGhost({ def, x, y }: { def: ShapeDef; x: number; y: number }) {
  const viewport = useEditorStore((s) => s.viewport);
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const portal = usePortalContainer();
  const api = useEditorStoreApi();
  const canvas = (
    portal?.querySelector('[data-testid="canvas"]') ??
    getInstanceRoot(api)?.querySelector('[data-testid="canvas"]')
  )?.getBoundingClientRect();
  const box = ghostScreenBox(
    { x, y },
    def.defaults,
    viewport,
    snapToGrid,
    canvas && canvas.width > 0 ? { left: canvas.left, top: canvas.top, width: canvas.width, height: canvas.height } : null,
  );
  const { width, height, fill, stroke, strokeWidth } = def.defaults;
  const node: ShapeNode = {
    id: 'ghost',
    type: def.type,
    x: 0,
    y: 0,
    width,
    height,
    fill,
    stroke,
    strokeWidth,
    text: '',
    fontSize: 14,
    groupId: null,
    rotation: 0,
    textAlign: 'center',
    textStyles: [],
    locked: false,
    lineHeight: 1.2,
    listType: 'none',
    hidden: false,
  };
  // 文本没有填充和描边，投放后也看不见形状；拖的时候补一圈同尺寸的框，方便对齐
  const bare = fill === 'none' && stroke === 'none';
  return (
    <div
      data-testid="shape-drag-ghost"
      className="pointer-events-none fixed z-50 opacity-70"
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
    >
      <svg width={box.width} height={box.height} viewBox={`0 0 ${width} ${height}`} overflow="visible">
        {bare && (
          <rect x={0} y={0} width={width} height={height} fill="none" stroke="currentColor" strokeWidth={1} />
        )}
        <ShapeGlyph spec={def.render(node)} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      </svg>
    </div>
  );
}

/** 拖拽中的幽灵预览：跟随指针（dragover 逐帧更新，dragend/drop 移除） */
interface DragGhost {
  def: ShapeDef;
  x: number;
  y: number;
}

interface ShapeItemProps {
  def: ShapeDef;
  /** 本项正被拖拽（grabbing 光标） */
  dragging: boolean;
  onDragStart: (e: React.DragEvent, def: ShapeDef) => void;
}

/**
 * 统一格子：240 栏宽、左右各 16、间隙 8，三列正好 64×64。
 * label 走 Tooltip。触发器须 w-full，否则格子被内容撑窄。
 */
function IconItem({ def, dragging, onDragStart }: ShapeItemProps) {
  return (
    <Tooltip label={def.label} className="w-full">
      <div
        data-shape-type={def.type}
        draggable
        onDragStart={(e) => onDragStart(e, def)}
        className={`flex h-16 w-full ${dragging ? 'cursor-grabbing' : 'cursor-grab'} items-center justify-center rounded-m border border-line text-primary transition-colors duration-[var(--dur-fast)] hover:bg-hover`}
      >
        <ShapeThumb def={def} />
      </div>
    </Tooltip>
  );
}

/**
 * 形状库内容区（分组列表 + 拖拽幽灵）；外壳（aside/折叠宽度动画）已上提至 SidePanel。
 * image 仅经 文件选择/粘贴/拖入 创建（带 dataUrl）；不出现在形状库，避免拖出无图空白节点。
 */
export function ShapeLibrary() {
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

  // 拖拽幽灵预览（HTML5 drag：坐标经 window dragover 逐帧读，dragend/drop 终止）
  const [ghost, setGhost] = useState<DragGhost | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // 隐藏原生拖拽残影用的 1×1 透明替身（setDragImage 目标须在文档内）
  const shimRef = useRef<HTMLDivElement | null>(null);

  const handleDragStart = (e: React.DragEvent, def: ShapeDef) => {
    e.dataTransfer.setData('application/x-aidraw-shape', def.type);
    e.dataTransfer.effectAllowed = 'copy';
    try {
      const shim = document.createElement('div');
      shim.style.cssText = 'position:fixed;top:-100px;left:-100px;width:1px;height:1px;opacity:0;';
      rootRef.current?.appendChild(shim);
      e.dataTransfer.setDragImage(shim, 0, 0);
      shimRef.current = shim;
    } catch {
      /* 环境不支持 setDragImage 时保留原生残影，幽灵预览照常 */
    }
    setGhost({
      def,
      x: Number.isFinite(e.clientX) ? e.clientX : 0,
      y: Number.isFinite(e.clientY) ? e.clientY : 0,
    });
  };

  const ghostActive = ghost !== null;
  useEffect(() => {
    if (!ghostActive) return;
    const move = (e: DragEvent) => setGhost((g) => (g ? { ...g, x: e.clientX, y: e.clientY } : g));
    const end = () => setGhost(null);
    window.addEventListener('dragover', move);
    window.addEventListener('dragend', end);
    window.addEventListener('drop', end);
    return () => {
      window.removeEventListener('dragover', move);
      window.removeEventListener('dragend', end);
      window.removeEventListener('drop', end);
      shimRef.current?.remove();
      shimRef.current = null;
    };
  }, [ghostActive]);

  return (
    <div
      ref={rootRef}
      data-testid="shape-library"
      className="flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto py-3"
    >
      {[...groups].map(([group, defs]) => {
          const groupCollapsed = collapsedGroups.has(group);
          return (
            <div key={group} className="flex flex-col gap-2">
              <button
                type="button"
                data-testid={`shape-group-toggle-${group}`}
                aria-expanded={!groupCollapsed}
                onClick={() => toggleGroup(group)}
                className="flex h-8 w-full cursor-pointer items-center gap-1 px-4 text-left transition-colors duration-[var(--dur-fast)] hover:bg-hover"
              >
                {groupCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span className="text-caption font-medium text-secondary">
                  {group}
                </span>
              </button>
              {!groupCollapsed && (
                <div className="grid grid-cols-3 gap-2 px-4">
                  {defs.map((def) => (
                    <IconItem key={def.type} def={def} dragging={ghost?.def.type === def.type} onDragStart={handleDragStart} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      {ghost && <DragGhost def={ghost.def} x={ghost.x} y={ghost.y} />}
    </div>
  );
}
