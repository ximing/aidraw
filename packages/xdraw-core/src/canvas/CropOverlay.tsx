import { useEditorStore } from '../editor/context';
import { currentPage } from '../core/state/initial';
import { nodeBBox } from '../core/geometry/bbox';
import type { HandlePosition } from '../interactions/machine';

const HANDLES: ReadonlyArray<{ pos: HandlePosition; cursor: string }> = [
  { pos: 'nw', cursor: 'nwse-resize' },
  { pos: 'n', cursor: 'ns-resize' },
  { pos: 'ne', cursor: 'nesw-resize' },
  { pos: 'e', cursor: 'ew-resize' },
  { pos: 'se', cursor: 'nwse-resize' },
  { pos: 's', cursor: 'ns-resize' },
  { pos: 'sw', cursor: 'nesw-resize' },
  { pos: 'w', cursor: 'ew-resize' },
];

function handleCenter(box: { x: number; y: number; width: number; height: number }, pos: HandlePosition) {
  const x = pos.includes('w') ? box.x : pos.includes('e') ? box.x + box.width : box.x + box.width / 2;
  const y = pos.includes('n') ? box.y : pos.includes('s') ? box.y + box.height : box.y + box.height / 2;
  return { x, y };
}

/**
 * 裁剪模式浮层：显示矩形框 + 8 个 crop 手柄（data-crop-handle，命中优先级最高）。
 * 渲染在世界坐标系内（Canvas 的 viewport <g> 内）；节点被删时不渲染（machine 侧防御性退出）。
 * v1 简化：不做未裁剪区域的暗化预览，只画框与手柄。
 */
export function CropOverlay() {
  const tool = useEditorStore((s) => s.tool);
  const zoom = useEditorStore((s) => s.viewport.zoom);
  const nodeId = tool.name === 'cropping' || tool.name === 'cropDragging' ? tool.nodeId : null;
  const node = useEditorStore((s) => (nodeId ? currentPage(s.state).nodes[nodeId] : undefined));
  if (!nodeId || !node?.image) return null;

  const box = nodeBBox(node);
  const hs = 10 / zoom;
  const sw = 1.5 / zoom;

  return (
    <g data-testid="crop-overlay">
      <rect
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={sw}
        pointerEvents="none"
      />
      {HANDLES.map(({ pos, cursor }) => {
        const c = handleCenter(box, pos);
        return (
          <rect
            key={pos}
            data-crop-handle={pos}
            x={c.x - hs / 2}
            y={c.y - hs / 2}
            width={hs}
            height={hs}
            fill="var(--panel-bg)"
            stroke="var(--accent)"
            strokeWidth={sw}
            style={{ cursor }}
          />
        );
      })}
    </g>
  );
}
