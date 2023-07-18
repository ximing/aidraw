import { useEditorStore } from '../editor/context';
import { currentPage } from '../core/state/initial';
import { nodeBBox, unionBBox, type BBox } from '../core/geometry/bbox';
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

function handleCenter(box: BBox, pos: HandlePosition): { x: number; y: number } {
  const x = pos.includes('w') ? box.x : pos.includes('e') ? box.x + box.width : box.x + box.width / 2;
  const y = pos.includes('n') ? box.y : pos.includes('s') ? box.y + box.height : box.y + box.height / 2;
  return { x, y };
}

export function SelectionOverlay() {
  const selection = useEditorStore((s) => s.state.selection);
  const nodes = useEditorStore((s) => currentPage(s.state).nodes);
  const zoom = useEditorStore((s) => s.viewport.zoom);
  const toolName = useEditorStore((s) => s.tool.name);

  const selected = selection.nodeIds.map((id) => nodes[id]).filter((n) => n !== undefined);
  if (selected.length === 0) return null;

  // 连线/重连期间隐藏 resize/rotate handle：n/e/s/w handle 与锚点同位（边中点），
  // 叠在锚点上层会抢走连线吸附命中；连线工具（connector）期间同理——
  // 此时工具态也不可能有 resize 操作
  const anyLocked = selected.some((n) => n.locked);
  // 含锁定节点的选区不可缩放/旋转（resize/rotate 入口同样拒绝），handle 直接不渲染
  const handlesVisible =
    toolName !== 'connecting' && toolName !== 'reconnecting' && toolName !== 'connector' && !anyLocked;

  const box = unionBBox(selected.map(nodeBBox));
  const hs = 8 / zoom;
  const sw = 1 / zoom;

  return (
    <g>
      <rect
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={sw}
        strokeDasharray={`${4 / zoom} ${4 / zoom}`}
        pointerEvents="none"
      />
      {anyLocked && (
        // 锁定标记：选框右上角徽标（scale(1/zoom) 下用固定像素尺寸，视觉恒定）
        <g
          data-testid="lock-badge"
          transform={`translate(${box.x + box.width}, ${box.y}) scale(${1 / zoom})`}
          pointerEvents="none"
        >
          <circle r={8} fill="var(--bg-panel)" stroke="var(--accent)" strokeWidth={1} />
          <path
            d="M -2.4 0.4 v -1.8 a 2.4 2.4 0 0 1 4.8 0 v 1.8 M -3.4 0.4 h 6.8 v 5 h -6.8 Z"
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {handlesVisible && selected.length === 1 && (
        <g>
          <line
            x1={box.x + box.width / 2}
            y1={box.y}
            x2={box.x + box.width / 2}
            y2={box.y - 24 / zoom}
            stroke="var(--accent)"
            strokeWidth={sw}
            pointerEvents="none"
          />
          <circle
            data-rotate-handle
            className="xdraw-handle"
            cx={box.x + box.width / 2}
            cy={box.y - 24 / zoom}
            r={5 / zoom}
            fill="var(--bg-panel)"
            stroke="var(--accent)"
            strokeWidth={sw}
            style={{ cursor: 'grab' }}
          />
        </g>
      )}
      {handlesVisible && HANDLES.map(({ pos, cursor }) => {
        const c = handleCenter(box, pos);
        return (
          <rect
            key={pos}
            data-handle={pos}
            className="xdraw-handle"
            x={c.x - hs / 2}
            y={c.y - hs / 2}
            width={hs}
            height={hs}
            fill="var(--bg-panel)"
            stroke="var(--accent)"
            strokeWidth={sw}
            style={{ cursor }}
          />
        );
      })}
    </g>
  );
}
