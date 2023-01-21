import { useRef } from 'react';
import { useEditorStore } from '../store/editorStore';
import { GRID_SIZE, screenToWorld, zoomAtPoint } from '../store/viewport';
import { currentPage } from '../core/state/initial';
import { createNode, SHAPE_DEFAULTS } from '../core/model/factories';
import type { AnchorPosition, ShapeType } from '../core/model/types';
import {
  handleDoubleClick,
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  type HandlePosition,
  type HitTarget,
  type PointerEvt,
} from '../interactions/machine';
import { GridBackground } from './GridBackground';
import { NodeView } from './NodeView';
import { SelectionOverlay } from './SelectionOverlay';

function resolveHit(e: { target: EventTarget | null }): HitTarget {
  const el = e.target instanceof Element ? e.target : null;
  if (!el) return { kind: 'canvas' };
  const handle = el.closest('[data-handle]');
  if (handle) return { kind: 'handle', handle: handle.getAttribute('data-handle') as HandlePosition };
  const anchor = el.closest('[data-anchor]');
  if (anchor) {
    return {
      kind: 'anchor',
      nodeId: anchor.getAttribute('data-anchor-node') ?? '',
      anchor: anchor.getAttribute('data-anchor') as AnchorPosition,
    };
  }
  const node = el.closest('[data-node-id]');
  if (node) return { kind: 'node', id: node.getAttribute('data-node-id') ?? '' };
  const edge = el.closest('[data-edge-id]');
  if (edge) return { kind: 'edge', id: edge.getAttribute('data-edge-id') ?? '' };
  return { kind: 'canvas' };
}

export function Canvas({ children }: { children?: React.ReactNode }) {
  const state = useEditorStore((s) => s.state);
  const tool = useEditorStore((s) => s.tool);
  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);
  const applyMachineResult = useEditorStore((s) => s.applyMachineResult);
  const dispatch = useEditorStore((s) => s.dispatch);
  const ref = useRef<SVGSVGElement>(null);

  const localPoint = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  const toPointerEvt = (e: React.PointerEvent | React.MouseEvent): PointerEvt => {
    const { sx, sy } = localPoint(e);
    return { world: screenToWorld(viewport, sx, sy), shiftKey: e.shiftKey, target: resolveHit(e) };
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

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    applyMachineResult(handlePointerDown({ state, tool }, toPointerEvt(e)));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    applyMachineResult(handlePointerMove({ state, tool }, toPointerEvt(e)));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    applyMachineResult(handlePointerUp({ state, tool }, toPointerEvt(e)));
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    applyMachineResult(handleDoubleClick({ state, tool }, toPointerEvt(e)));
  };

  const onDrop = (e: React.DragEvent) => {
    const type = e.dataTransfer.getData('application/x-aidraw-shape') as ShapeType;
    if (!type) return;
    e.preventDefault();
    const { sx, sy } = localPoint(e);
    const w = screenToWorld(viewport, sx, sy);
    const snap = (v: number) => Math.round(v / GRID_SIZE) * GRID_SIZE;
    const node = createNode(type, snap(w.x - SHAPE_DEFAULTS[type].width / 2), snap(w.y - SHAPE_DEFAULTS[type].height / 2));
    dispatch({ steps: [
      { kind: 'insertNode', pageId: state.meta.currentPageId, node },
      { kind: 'setSelection', selection: { nodeIds: [node.id], edgeIds: [] } },
    ], label: `插入${type}` });
  };

  const page = currentPage(state);

  return (
    <svg
      ref={ref}
      className="h-full w-full touch-none select-none"
      style={{ background: 'var(--canvas-bg)' }}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={onDrop}
    >
      <g transform={`translate(${-viewport.x * viewport.zoom}, ${-viewport.y * viewport.zoom}) scale(${viewport.zoom})`}>
        <GridBackground />
        {page.nodeOrder.map((id) => (
          <NodeView key={id} node={page.nodes[id]} />
        ))}
        <SelectionOverlay />
        {tool.name === 'marquee' && (
          <rect
            x={Math.min(tool.startWorld.x, tool.currentWorld.x)}
            y={Math.min(tool.startWorld.y, tool.currentWorld.y)}
            width={Math.abs(tool.currentWorld.x - tool.startWorld.x)}
            height={Math.abs(tool.currentWorld.y - tool.startWorld.y)}
            fill="var(--accent)"
            fillOpacity={0.1}
            stroke="var(--accent)"
            strokeWidth={1 / viewport.zoom}
            strokeDasharray={`${4 / viewport.zoom} ${4 / viewport.zoom}`}
            pointerEvents="none"
          />
        )}
        {children}
      </g>
    </svg>
  );
}
