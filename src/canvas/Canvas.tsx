import { useRef } from 'react';
import { useEditorStore } from '../store/editorStore';
import { zoomAtPoint } from '../store/viewport';
import { GridBackground } from './GridBackground';

export function Canvas({ children }: { children?: React.ReactNode }) {
  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);
  const ref = useRef<SVGSVGElement>(null);

  const localPoint = (e: React.WheelEvent | React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  const onWheel = (e: React.WheelEvent) => {
    const { sx, sy } = localPoint(e);
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * 0.01);
      setViewport(zoomAtPoint(viewport, sx, sy, factor));
    } else {
      setViewport({ ...viewport, x: viewport.x + e.deltaX / viewport.zoom, y: viewport.y + e.deltaY / viewport.zoom });
    }
  };

  return (
    <svg
      ref={ref}
      className="h-full w-full touch-none select-none"
      style={{ background: 'var(--canvas-bg)' }}
      onWheel={onWheel}
    >
      <g transform={`translate(${-viewport.x * viewport.zoom}, ${-viewport.y * viewport.zoom}) scale(${viewport.zoom})`}>
        <GridBackground />
        {children}
      </g>
    </svg>
  );
}
