import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEditorStore } from '../../editor/context';
import type { ShapeNode } from '../../core/model/types';
import { alignNodes, distributeNodes, type AlignMode, type NodeUpdate } from '../../core/geometry/align';
import { IconButton } from '../primitives/IconButton';
import { SectionTitle } from '../primitives/Panel';

const ALIGN_BUTTONS: { mode: AlignMode; label: string; icon: ReactNode }[] = [
  { mode: 'left', label: '左对齐', icon: <AlignStartVertical className="h-3.5 w-3.5" /> },
  { mode: 'centerX', label: '居中', icon: <AlignCenterVertical className="h-3.5 w-3.5" /> },
  { mode: 'right', label: '右对齐', icon: <AlignEndVertical className="h-3.5 w-3.5" /> },
  { mode: 'top', label: '顶对齐', icon: <AlignStartHorizontal className="h-3.5 w-3.5" /> },
  { mode: 'centerY', label: '垂直居中', icon: <AlignCenterHorizontal className="h-3.5 w-3.5" /> },
  { mode: 'bottom', label: '底对齐', icon: <AlignEndHorizontal className="h-3.5 w-3.5" /> },
];
const DISTRIBUTE_BUTTONS: { axis: 'h' | 'v'; label: string; icon: ReactNode }[] = [
  { axis: 'h', label: '水平分布', icon: <AlignHorizontalDistributeCenter className="h-3.5 w-3.5" /> },
  { axis: 'v', label: '垂直分布', icon: <AlignVerticalDistributeCenter className="h-3.5 w-3.5" /> },
];

/**
 * 多选对齐/分布（v0.6 M3：中文文字按钮 → lucide 图标按钮组，tooltip 即原中文名）。
 * 对齐/分布均为单条 Transaction（多个 updateNode），一次撤销即可还原。
 */
export function AlignSection({ nodes, pageId }: { nodes: ShapeNode[]; pageId: string }) {
  const dispatch = useEditorStore((s) => s.dispatch);

  const applyUpdates = (updates: NodeUpdate[], label: string) => {
    if (updates.length === 0) return;
    dispatch({
      steps: updates.map((u) => ({ kind: 'updateNode' as const, pageId, id: u.id, attrs: u.attrs })),
      label,
    });
  };

  return (
    <>
      <SectionTitle>对齐分布</SectionTitle>
      <div className="px-3 py-1 text-[11px] text-[var(--text-secondary)]">已选中 {nodes.length} 个对象</div>
      <div className="flex flex-wrap gap-1 px-3 py-1">
        {ALIGN_BUTTONS.map(({ mode, label, icon }) => (
          <IconButton
            key={mode}
            testid={`align-${mode}`}
            icon={icon}
            label={label}
            tooltipSide="bottom"
            onClick={() => applyUpdates(alignNodes(nodes, mode), '对齐')}
          />
        ))}
        {DISTRIBUTE_BUTTONS.map(({ axis, label, icon }) => (
          // 分布至少需 3 个节点（两端固定、中间等距），<3 时禁用
          <IconButton
            key={axis}
            testid={`distribute-${axis}`}
            icon={icon}
            label={label}
            tooltipSide="bottom"
            disabled={nodes.length < 3}
            onClick={() => applyUpdates(distributeNodes(nodes, axis), '分布')}
          />
        ))}
      </div>
    </>
  );
}
