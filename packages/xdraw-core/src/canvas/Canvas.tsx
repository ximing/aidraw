import { useEffect, useRef, useState } from 'react';
import { useEditorStore, useEditorStoreApi } from '../editor/context';
import { isActiveInstance } from '../editor/activeInstance';
import { screenToWorld, zoomAtPoint } from '../store/viewport';
import { currentPage } from '../core/state/initial';
import { createNode, DEFAULT_EDGE_LOOK } from '../core/model/factories';
import { getShape, hasShape } from '../core/shapes/registry';
import type { AnchorPosition, LineStyle, Point, ShapeType } from '../core/model/types';
import { endpointFloat, nodeBBox } from '../core/geometry/bbox';
import { edgePath } from '../core/geometry/waypoints';
import { previewRoutePoints } from '../interactions/states/connectTarget';
import { placedOrigin } from './placement';
import { insertImageFile } from './insertImage';
import {
  expandWithGroup,
  handleDoubleClick,
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  type HandlePosition,
  type HitTarget,
  type PointerEvt,
} from '../interactions/machine';
import { normalizeMenuTarget } from '../ui/contextMenuModel';
import { canvasCursor } from './cursor';
import { GridBackground } from './GridBackground';
import { NodeView } from './NodeView';
import { EdgeView } from './EdgeView';
import { SelectionOverlay } from './SelectionOverlay';
import { EdgeWaypointOverlay } from './EdgeWaypointOverlay';
import { AlignmentGuides } from './AlignmentGuides';
import { CropOverlay } from './CropOverlay';

// hidden 节点（v4）不渲染 → DOM 中无 data-node-id，命中检测天然打不到，无需在此特判
function resolveHitAt(el: Element | null): HitTarget {
  if (!el) return { kind: 'canvas' };
  // crop 手柄浮于一切之上（覆盖节点/选区 handle/锚点），最先判定
  const cropHandle = el.closest('[data-crop-handle]');
  if (cropHandle) return { kind: 'cropHandle', handle: cropHandle.getAttribute('data-crop-handle') as HandlePosition };
  const rotateHandle = el.closest('[data-rotate-handle]');
  if (rotateHandle) return { kind: 'rotateHandle' };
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
  // waypoint 菱形与段中点小圆叠在边命中层之上，先于 data-edge-id 判定
  const waypoint = el.closest('[data-waypoint-edge]');
  if (waypoint) {
    return {
      kind: 'waypoint',
      edgeId: waypoint.getAttribute('data-waypoint-edge') ?? '',
      index: Number(waypoint.getAttribute('data-waypoint-index') ?? 0),
    };
  }
  const edgeMid = el.closest('[data-edge-mid]');
  if (edgeMid) {
    return {
      kind: 'edgeMid',
      edgeId: edgeMid.getAttribute('data-edge-mid') ?? '',
      index: Number(edgeMid.getAttribute('data-seg-index') ?? 0),
    };
  }
  // 边端点重连 handle 同样在边命中层之上，先于 data-edge-id 判定
  const edgeEndpoint = el.closest('[data-edge-endpoint]');
  if (edgeEndpoint) {
    return {
      kind: 'edgeEndpoint',
      edgeId: edgeEndpoint.getAttribute('data-edge-endpoint') ?? '',
      end: (edgeEndpoint.getAttribute('data-end') ?? 'target') as 'source' | 'target',
    };
  }
  const node = el.closest('[data-node-id]');
  if (node) return { kind: 'node', id: node.getAttribute('data-node-id') ?? '' };
  const edge = el.closest('[data-edge-id]');
  if (edge) return { kind: 'edge', id: edge.getAttribute('data-edge-id') ?? '' };
  return { kind: 'canvas' };
}

function resolveHit(e: { target: EventTarget | null }): HitTarget {
  return resolveHitAt(e.target instanceof Element ? e.target : null);
}

function hitKey(hit: HitTarget): string {
  if (hit.kind === 'anchor') return `anchor:${hit.nodeId}:${hit.anchor}`;
  if (hit.kind === 'node') return `node:${hit.id}`;
  return 'canvas';
}

function isEditableTarget(t: EventTarget | null): boolean {
  return (
    t instanceof HTMLElement &&
    (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
  );
}

/** 格式刷应用后的双击抑制窗口（ms）：stylePick 双击 = 应用样式，不进入文本编辑 */
const STYLE_APPLIED_DBLCLICK_WINDOW = 400;

/** 剪贴板中取第一个图片文件；无图片返回 null（文本/内部节点粘贴由 useKeyboard 处理） */
function clipboardImageFile(data: DataTransfer | null): File | null {
  for (const item of Array.from(data?.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) return f;
    }
  }
  return null;
}

/** 连线过程中的线：外观与 EdgeView 同一套（路径、颜色、粗细、箭头），不参与命中 */
function EdgePreview({
  pts,
  stroke,
  strokeWidth,
  dash,
  arrowStart,
  arrowEnd,
  lineStyle,
}: {
  pts: Point[];
  stroke: string;
  strokeWidth: number;
  dash: boolean;
  arrowStart: boolean;
  arrowEnd: boolean;
  lineStyle: LineStyle;
}) {
  if (pts.length < 2) return null;
  return (
    <path
      data-testid="edge-preview"
      d={edgePath(pts, lineStyle)}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeDasharray={dash ? '8 4' : undefined}
      markerStart={arrowStart ? 'url(#arrow)' : undefined}
      markerEnd={arrowEnd ? 'url(#arrow)' : undefined}
      pointerEvents="none"
    />
  );
}

export function Canvas({
  children,
  onContextMenu,
}: {
  children?: React.ReactNode;
  /** 右键菜单回调：Canvas 完成命中解析与选区调整后上抛（client 坐标 + HitTarget） */
  onContextMenu?: (e: React.MouseEvent, target: HitTarget) => void;
}) {
  const state = useEditorStore((s) => s.state);
  const tool = useEditorStore((s) => s.tool);
  const viewport = useEditorStore((s) => s.viewport);
  const setViewport = useEditorStore((s) => s.setViewport);
  const applyMachineResult = useEditorStore((s) => s.applyMachineResult);
  const setPointerScreen = useEditorStore((s) => s.setPointerScreen);
  const snapToGrid = useEditorStore((s) => s.snapToGrid);
  const gridVisible = useEditorStore((s) => s.gridVisible);
  const guidesEnabled = useEditorStore((s) => s.guidesEnabled);
  const spaceDown = useEditorStore((s) => s.spaceDown);
  const dispatch = useEditorStore((s) => s.dispatch);
  const api = useEditorStoreApi();
  const ref = useRef<SVGSVGElement>(null);
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
  // 连线/重连过程中指针下的命中（pointer capture 会把 event.target 钉在 svg 上，须按坐标重测）
  const [connectHit, setConnectHit] = useState<HitTarget>({ kind: 'canvas' });

  // 粘贴图片：window 级监听（真实 Ctrl+V 的 paste 事件落在 body 上，不经过 svg；
  // 内部节点粘贴已在 useKeyboard keydown 阶段 preventDefault，不会到达这里）。
  // 多实例门控：仅活动实例消费（与 useKeyboard 同一判定）
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!isActiveInstance(api)) return;
      if (isEditableTarget(e.target)) return;
      const file = clipboardImageFile(e.clipboardData);
      if (!file) return;
      e.preventDefault();
      void insertImageFile(api, file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [api]);

  const localPoint = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  const toPointerEvt = (e: React.PointerEvent | React.MouseEvent): PointerEvt => {
    const { sx, sy } = localPoint(e);
    // 世界坐标换算同样吃最新 viewport（getState），避免与机器输入的 viewport 不一致
    return { world: screenToWorld(api.getState().viewport, sx, sy), shiftKey: e.shiftKey, altKey: e.altKey, target: resolveHit(e) };
  };

  // 首 pointermove 失效根治：pointerdown 的 setTool 尚未触发 React 重渲染时，
  // 紧随的 move 若读渲染闭包里的 tool/state 会拿到旧值（机器仍停留在 idle）。
  // down/move/up 统一从 getState() 取最新快照，绕开闭包时滞。
  const machineInput = () => {
    const s = api.getState();
    return {
      state: s.state,
      tool: s.tool,
      snapToGrid: s.snapToGrid,
      guidesEnabled: s.guidesEnabled,
      spaceDown: s.spaceDown,
      viewport: s.viewport,
    };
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
    applyMachineResult(handlePointerDown(machineInput(), toPointerEvt(e)));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { sx, sy } = localPoint(e);
    setPointerScreen({ x: sx, y: sy });
    const toolName = api.getState().tool.name;
    if (toolName === 'connecting' || toolName === 'reconnecting') {
      const hit = resolveHitAt(document.elementFromPoint(e.clientX, e.clientY));
      setConnectHit((prev) => (hitKey(prev) === hitKey(hit) ? prev : hit));
    }
    applyMachineResult(handlePointerMove(machineInput(), toPointerEvt(e)));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    // 与 onDoubleClick 同理：pointerdown 的 setPointerCapture 会把 pointerup 重定向到 svg 根元素，
    // 这里按坐标重新命中，保证 connect/reconnect 的 up 能解析出 anchor/node 落点
    const { sx, sy } = localPoint(e);
    const evt: PointerEvt = {
      world: screenToWorld(api.getState().viewport, sx, sy),
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      target: resolveHitAt(document.elementFromPoint(e.clientX, e.clientY)),
    };
    applyMachineResult(handlePointerUp(machineInput(), evt));
    setConnectHit({ kind: 'canvas' });
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!onContextMenu) return;
    // 与 pointerup/dblclick 同理：按坐标重新命中；waypoint/段中点/端点归一到所属边，
    // anchor 归到所属节点，resize/rotate handle 归到当前选中节点（统一走节点菜单）
    const raw = resolveHitAt(document.elementFromPoint(e.clientX, e.clientY));
    const target: HitTarget = normalizeMenuTarget(raw, state.selection.nodeIds[0] ?? null);
    // 命中节点/边且不在选区内：先选中（与左键 pointerdown 同语义，节点按组扩展）
    if (target.kind === 'node' && !state.selection.nodeIds.includes(target.id)) {
      dispatch({
        steps: [{ kind: 'setSelection', selection: { nodeIds: expandWithGroup(page, [target.id]), edgeIds: [] } }],
        addToHistory: false,
      });
    } else if (target.kind === 'edge' && !state.selection.edgeIds.includes(target.id)) {
      dispatch({
        steps: [{ kind: 'setSelection', selection: { nodeIds: [], edgeIds: [target.id] } }],
        addToHistory: false,
      });
    }
    onContextMenu(e, target);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    // 抓手期间屏蔽双击进入文本编辑
    if (spaceDown) return;
    // pointerdown 的 setPointerCapture 会把 click/dblclick 重定向到 svg 根元素，
    // 这里按坐标重新命中，保证双击节点/waypoint 能解析出正确的 HitTarget
    const { sx, sy } = localPoint(e);
    const evt: PointerEvt = {
      world: screenToWorld(viewport, sx, sy),
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      target: resolveHitAt(document.elementFromPoint(e.clientX, e.clientY)),
    };
    // 格式刷双击：第一次 pointerdown 应用样式后 tool 已回 idle，
    // 凭 store 时间戳窗口换算「刚刚应用样式」信号传入机器，抑制进入文本编辑
    const recentStyleApplied =
      Date.now() - api.getState().lastStyleAppliedAt < STYLE_APPLIED_DBLCLICK_WINDOW;
    applyMachineResult(handleDoubleClick({ state, tool, snapToGrid, guidesEnabled, recentStyleApplied }, evt));
  };

  const onDrop = (e: React.DragEvent) => {
    const { sx, sy } = localPoint(e);
    const w = screenToWorld(viewport, sx, sy);
    // 图片文件拖入优先于形状拖放
    const imageFile = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (imageFile) {
      e.preventDefault();
      void insertImageFile(api, imageFile, w, true);
      return;
    }
    const type = e.dataTransfer.getData('application/x-aidraw-shape') as ShapeType;
    // dataTransfer 属外部输入：未注册 type 直接忽略，避免 getShape 抛错
    if (!type || !hasShape(type)) return;
    e.preventDefault();
    const d = getShape(type).defaults;
    const origin = placedOrigin(w, d.width, d.height, snapToGrid);
    const node = createNode(type, origin.x, origin.y);
    dispatch({ steps: [
      { kind: 'insertNode', pageId: state.meta.currentPageId, node },
      { kind: 'setSelection', selection: { nodeIds: [node.id], edgeIds: [] } },
    ], label: `插入${type}` });
  };

  const page = currentPage(state);
  // 抓手光标优先级最高：panning 中 grabbing，idle 态按住 Space 待抓 grab
  const cursor = canvasCursor(tool, spaceDown);
  const connecting = tool.name === 'connecting' ? tool : null;
  const connectingFrom = connecting ? page.nodes[connecting.sourceNodeId] : undefined;
  // 预览与落下后的边同一条路径：正交、同色、同粗细、同箭头。命中节点时端点与 up 一致。
  const connectingPoints =
    connecting && connectingFrom
      ? previewRoutePoints(
          {
            bbox: nodeBBox(connectingFrom),
            anchor: connecting.sourceAnchor,
            float: connecting.sourceFloat,
          },
          page.nodes,
          connectHit,
          connecting.currentWorld,
          [],
          false,
          connecting.sourceNodeId,
        )
      : null;
  const reconnecting = tool.name === 'reconnecting' ? tool : null;
  const recEdge = reconnecting ? page.edges[reconnecting.edgeId] : undefined;
  const recFixed = recEdge ? (reconnecting!.end === 'source' ? recEdge.target : recEdge.source) : undefined;
  const recFixedNode = recFixed ? page.nodes[recFixed.nodeId] : undefined;
  const reconnectPoints =
    reconnecting && recEdge && recFixed && recFixedNode
      ? previewRoutePoints(
          { bbox: nodeBBox(recFixedNode), anchor: recFixed.anchor, float: endpointFloat(recFixed) },
          page.nodes,
          connectHit,
          reconnecting.currentWorld,
          recEdge.waypoints,
          reconnecting.end === 'source',
        )
      : null;

  return (
    <svg
      ref={ref}
      data-testid="canvas"
      className="h-full w-full touch-none select-none"
      style={{ background: 'var(--bg-canvas)', cursor }}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerOver={(e) => {
        const hit = resolveHit(e);
        if (hit.kind === 'node') setHoverNodeId(hit.id);
        else if (hit.kind === 'anchor') setHoverNodeId(hit.nodeId);
        else setHoverNodeId(null);
      }}
      onPointerLeave={() => {
        setHoverNodeId(null);
        setPointerScreen(null);
      }}
      onDoubleClick={onDoubleClick}
      onContextMenu={handleContextMenu}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={onDrop}
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
        </marker>
      </defs>
      <g transform={`translate(${-viewport.x * viewport.zoom}, ${-viewport.y * viewport.zoom}) scale(${viewport.zoom})`}>
        {gridVisible && <GridBackground />}
        {/* 边画在节点下层：端点贴边界不受影响，且 fallback 路由穿过形状内部时不抢节点命中。
            任一端 hidden 的边连带不渲染（v4，与导出同规） */}
        {page.edgeOrder
          .filter((id) => {
            const e = page.edges[id];
            return e && !page.nodes[e.source.nodeId]?.hidden && !page.nodes[e.target.nodeId]?.hidden;
          })
          .map((id) => (
            <EdgeView key={id} edge={page.edges[id]} />
          ))}
        {connectingPoints && (
          <EdgePreview
            pts={connectingPoints}
            stroke={DEFAULT_EDGE_LOOK.stroke}
            strokeWidth={DEFAULT_EDGE_LOOK.strokeWidth}
            dash={DEFAULT_EDGE_LOOK.dash}
            arrowStart={DEFAULT_EDGE_LOOK.arrowStart}
            arrowEnd={DEFAULT_EDGE_LOOK.arrowEnd}
            lineStyle={DEFAULT_EDGE_LOOK.lineStyle}
          />
        )}
        {recEdge && reconnectPoints && (
          <EdgePreview
            pts={reconnectPoints}
            stroke={recEdge.stroke}
            strokeWidth={recEdge.strokeWidth}
            dash={recEdge.dash}
            arrowStart={recEdge.arrowStart}
            arrowEnd={recEdge.arrowEnd}
            lineStyle={recEdge.lineStyle}
          />
        )}
        {/* hidden 节点不渲染（v4）：不渲染即不可命中，无需命中层特判 */}
        {page.nodeOrder
          .filter((id) => !page.nodes[id]?.hidden)
          .map((id) => (
            <NodeView
              key={id}
              node={page.nodes[id]}
              showAnchors={
                connecting !== null || reconnecting !== null || tool.name === 'connector' || hoverNodeId === id
              }
            />
          ))}
        <SelectionOverlay />
        <EdgeWaypointOverlay />
        <AlignmentGuides />
        <CropOverlay />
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
