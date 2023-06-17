import { Eye, EyeOff, Lock, Square, Unlock } from 'lucide-react';
import type { ShapeNode } from '../core/model/types';
import { nodeDisplayName } from '../core/model/nodename';
import { getShape, hasShape } from '../core/shapes/registry';
import '../core/shapes/basic'; // 副作用导入：保证内置形状已注册（hasShape/getShape 查询前提）
import '../core/shapes/flow';
import { ShapeGlyph } from '../canvas/ShapeGlyph';
import { InlineRenameInput } from './primitives/InlineRenameInput';
import { Tooltip } from './primitives/Tooltip';

/** 行尾按钮命中区 16×16（同 PageTabs × 删除模式） */
const ROW_BTN_CLASS =
  'flex h-4 w-4 shrink-0 items-center justify-center rounded-[var(--radius-s)] bg-transparent leading-none transition-colors duration-100 hover:bg-[var(--hover-bg)]';

/** 行内拖拽渲染态（由 LayerPanel 下发；null = 本行未被拖） */
export interface LayerDragRender {
  nodeId: string;
  dy: number;
}

/** 类型图标：已注册形状用注册表缩略 spec，未注册 type 用 lucide 通用图标兜底 */
function LayerTypeIcon({ node }: { node: ShapeNode }) {
  if (hasShape(node.type)) {
    return (
      <svg width="16" height="12" viewBox="0 0 32 24" aria-hidden className="shrink-0">
        <ShapeGlyph spec={getShape(node.type).icon()} fill="none" stroke="currentColor" strokeWidth={2} />
      </svg>
    );
  }
  return <Square size={12} aria-hidden className="shrink-0" />;
}

export interface LayerRowProps {
  node: ShapeNode;
  /** 在 selection.nodeIds 中（组成员扩展后与画布同语义） */
  selected: boolean;
  renaming: boolean;
  /** 本行正被拖拽时的渲染态（null = 未被拖） */
  drag: LayerDragRender | null;
  /** 让位位移（仅其他行且拖拽中；0 = 不动） */
  shiftY: number;
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onSelect: (shiftKey: boolean) => void;
  onStartRename: () => void;
  onCommitRename: (name: string) => void;
  onCancelRename: () => void;
  onToggleHidden: () => void;
  onToggleLocked: () => void;
}

/** 图层面板行：类型图标 + 名称（truncate）+ 行尾眼睛/锁定；双击重命名；hidden 行视觉弱化 */
export function LayerRow({
  node,
  selected,
  renaming,
  drag,
  shiftY,
  onPointerDown,
  onSelect,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onToggleHidden,
  onToggleLocked,
}: LayerRowProps) {
  const displayName = nodeDisplayName(node);
  if (renaming) {
    // 进入重命名时重挂载（父级控制 renamingId 切换），draft 重置为当前显示名
    return (
      <div className="px-1">
        <InlineRenameInput
          initialValue={displayName}
          testid="layer-rename-input"
          inputClassName="min-w-0 flex-1"
          onCommit={onCommitRename}
          onCancel={onCancelRename}
        />
      </div>
    );
  }
  const style: React.CSSProperties = {};
  if (drag) {
    // 被拖行：跟随指针 + 半透明 + 置顶；无过渡（逐帧跟随）
    style.transform = `translateY(${drag.dy}px)`;
    style.opacity = 0.6;
    style.zIndex = 10;
    style.cursor = 'grabbing';
  } else if (shiftY !== 0) {
    // 其余行按插入位实时让位；落位后 drag=null 无过渡归位
    style.transform = `translateY(${shiftY}px)`;
    style.transition = 'transform var(--anim-fast) ease';
  }
  return (
    // 整名 tooltip：名称截断（min-w-0 + ellipsis）时仍可读全名
    <Tooltip label={displayName}>
      <div
        data-testid={`layer-row-${node.id}`}
        data-layer-id={node.id}
        data-dragging={drag !== null || undefined}
        role="option"
        aria-selected={selected}
        onPointerDown={onPointerDown}
        onClick={(e) => onSelect(e.shiftKey)}
        onDoubleClick={onStartRename}
        className={`group relative flex h-7 cursor-pointer items-center gap-1.5 rounded-[var(--radius-s)] px-1.5 text-xs select-none${
          selected ? ' bg-[var(--sidebar-active)]' : ' bg-transparent hover:bg-[var(--sidebar-hover)]'
        }${node.hidden ? ' opacity-50' : ''}`}
        style={style}
      >
        <LayerTypeIcon node={node} />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">{displayName}</span>
        {/* 眼睛/锁定：激活态（hidden/locked=true）常显，否则 group-hover 才显 */}
        <button
          type="button"
          data-testid={`layer-eye-${node.id}`}
          aria-label={node.hidden ? '显示' : '隐藏'}
          onClick={(e) => {
            e.stopPropagation(); // 不触发选中
            onToggleHidden();
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          className={`${node.hidden ? '' : 'invisible group-hover:visible '}${ROW_BTN_CLASS}`}
        >
          {node.hidden ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>
        <button
          type="button"
          data-testid={`layer-lock-${node.id}`}
          aria-label={node.locked ? '解锁' : '锁定'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleLocked();
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          className={`${node.locked ? '' : 'invisible group-hover:visible '}${ROW_BTN_CLASS}`}
        >
          {node.locked ? <Lock size={12} /> : <Unlock size={12} />}
        </button>
      </div>
    </Tooltip>
  );
}
