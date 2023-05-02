import { GRID_SIZE } from '../store/viewport';

export function GridBackground() {
  const small = GRID_SIZE, big = GRID_SIZE * 10;
  return (
    <>
      <defs>
        <pattern id="grid-small" width={small} height={small} patternUnits="userSpaceOnUse">
          <path d={`M ${small} 0 L 0 0 0 ${small}`} fill="none" stroke="var(--grid-line)" strokeWidth={0.5} />
        </pattern>
        <pattern id="grid-big" width={big} height={big} patternUnits="userSpaceOnUse">
          <rect width={big} height={big} fill="url(#grid-small)" />
          <path d={`M ${big} 0 L 0 0 0 ${big}`} fill="none" stroke="var(--grid-line-strong)" strokeWidth={1} />
        </pattern>
      </defs>
      {/* 足够大的背景矩形，随世界组一起变换；用负偏移覆盖可视区 */}
      <rect x={-100000} y={-100000} width={200000} height={200000} fill="url(#grid-big)" />
    </>
  );
}
