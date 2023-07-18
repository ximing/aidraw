import { useEditorStore } from '../editor/context';
import { pickGridStep } from '../core/geometry/ruler';

/** 主点间隔：每 10 格一个主点（延续旧粗线 100 世界单位的视觉节奏） */
const MAJOR_EVERY = 10;
/** 细点/主点的屏幕半径（px）：pattern 在世界变换内，世界单位半径需除以 zoom 保持屏幕尺寸恒定 */
const DOT_RADIUS = 1.4;
const MAJOR_DOT_RADIUS = 2.4;

/**
 * 点阵网格背景（Figma 风）：双层 SVG pattern，patternUnits=userSpaceOnUse 挂在世界变换 g 内，
 * pan/zoom 零 JS 开销；zoom 跨档时经 store 订阅切换 pattern 步长（密度自适应）。
 * 圆点放在瓦片原点：相邻瓦片各补四分之一拼出整点，点位即吸附格点整数倍。
 */
export function GridBackground() {
  const zoom = useEditorStore((s) => s.viewport.zoom);
  const small = pickGridStep(zoom);
  const big = small * MAJOR_EVERY;
  return (
    <>
      <defs>
        <pattern id="grid-dots" width={small} height={small} patternUnits="userSpaceOnUse">
          <circle cx={0} cy={0} r={DOT_RADIUS / zoom} fill="var(--grid-line)" />
        </pattern>
        <pattern id="grid-dots-major" width={big} height={big} patternUnits="userSpaceOnUse">
          <rect width={big} height={big} fill="url(#grid-dots)" />
          <circle cx={0} cy={0} r={MAJOR_DOT_RADIUS / zoom} fill="var(--grid-line-strong)" />
        </pattern>
      </defs>
      {/* 足够大的背景矩形，随世界组一起变换；用负偏移覆盖可视区 */}
      <rect x={-100000} y={-100000} width={200000} height={200000} fill="url(#grid-dots-major)" />
    </>
  );
}
