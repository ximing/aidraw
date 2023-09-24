import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditorStore, useEditorStoreApi } from '../editor/context';
import { currentPage } from '../core/state/initial';
import { expandWithGroup, selectionTr } from '../interactions/machine';
import { nodeDisplayName } from '../core/model/nodename';
import type { ShapeNode } from '../core/model/types';
import { LayerRow } from './LayerRow';

/** 行高（px）：纵向拖拽的让位位移量与插入位换算基准（固定行高免测量，happy-dom 亦可测） */
const ROW_H = 28;
/** 纵向位移超过该阈值才进入拖拽态（防误触，保留点击选中） */
const DRAG_THRESHOLD = 4;

/** 拖拽手势（ref 持有，pointer 事件热路径不触发渲染） */
interface DragGesture {
  nodeId: string;
  startY: number;
  /** 展示序列（顶→底）中的原下标 */
  originIndex: number;
  /** 最近一次插入位（其余行序列中的下标） */
  over: number;
  active: boolean;
}

/** 拖拽渲染态（setState 驱动：被拖行跟随 + 其余让位） */
interface DragRender {
  nodeId: string;
  dy: number;
  over: number;
  origin: number;
}

/**
 * 其余行的让位位移：被拖行原槽空出（高 ROW_H），插入位在其下时中间的行上移补位，
 * 插入位在其上时中间的行下移让位。displayIndex 为该行在展示序列中的下标。
 */
function shiftFor(drag: DragRender, displayIndex: number): number {
  // j = 该行在「排除被拖行」序列中的下标
  const j = displayIndex < drag.origin ? displayIndex : displayIndex - 1;
  if (drag.over <= drag.origin) {
    return j >= drag.over && j < drag.origin ? ROW_H : 0;
  }
  return j >= drag.origin && j < drag.over ? -ROW_H : 0;
}

/**
 * 图层面板：当前页节点按 nodeOrder 反转（顶→底）扁平列出（组成员 v1 不缩进）。
 * 点选/shift 多选与画布同语义（expandWithGroup + selectionTr 不进历史）；
 * 双击重命名；行尾眼睛/锁定 toggle（单条历史）；纵向拖拽调层走 moveNodes。
 */
export function LayerPanel() {
  const page = useEditorStore((s) => currentPage(s.state));
  const selection = useEditorStore((s) => s.state.selection);
  const dispatch = useEditorStore((s) => s.dispatch);
  const api = useEditorStoreApi();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragRender | null>(null);
  const gestureRef = useRef<DragGesture | null>(null);
  // 拖拽落位后的下一次 click 吞掉（pointerup 后浏览器仍会派发 click，不能触发选中变更）
  const suppressClickRef = useRef(false);

  // 展示序列 = nodeOrder 反转（顶→底）
  const displayIds = useMemo(() => [...page.nodeOrder].reverse(), [page.nodeOrder]);

  /** 点选/shift 多选：与画布 moveOnDown 同语义（组整体 toggle、shift 保留边选区、已选不重复 dispatch） */
  const selectNode = (nodeId: string, shiftKey: boolean) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const st = api.getState().state;
    const pg = currentPage(st);
    const cur = st.selection;
    const expanded = expandWithGroup(pg, [nodeId]);
    if (shiftKey) {
      const allIn = expanded.every((id) => cur.nodeIds.includes(id));
      const nodeIds = allIn
        ? cur.nodeIds.filter((id) => !expanded.includes(id))
        : [...cur.nodeIds, ...expanded.filter((id) => !cur.nodeIds.includes(id))];
      dispatch(selectionTr({ nodeIds, edgeIds: cur.edgeIds }));
      return;
    }
    const already =
      cur.edgeIds.length === 0 &&
      expanded.length === cur.nodeIds.length &&
      expanded.every((id) => cur.nodeIds.includes(id));
    if (already) return;
    dispatch(selectionTr({ nodeIds: expanded, edgeIds: [] }));
  };

  const toggleHidden = (node: ShapeNode) => {
    dispatch({
      steps: [{ kind: 'updateNode', pageId: page.id, id: node.id, attrs: { hidden: !node.hidden } }],
      label: node.hidden ? '显示' : '隐藏',
    });
  };

  const toggleLocked = (node: ShapeNode) => {
    dispatch({
      steps: [{ kind: 'updateNode', pageId: page.id, id: node.id, attrs: { locked: !node.locked } }],
      label: node.locked ? '解锁' : '锁定',
    });
  };

  const commitRename = (node: ShapeNode, name: string) => {
    setRenamingId(null);
    const trimmed = name.trim();
    // 空名或未修改时不 dispatch，避免空历史
    if (!trimmed || trimmed === nodeDisplayName(node)) return;
    dispatch({
      steps: [{ kind: 'updateNode', pageId: page.id, id: node.id, attrs: { name: trimmed } }],
      label: '重命名图层',
    });
  };

  /** 落位调层：展示序列插入位 over → nodeOrder（底→顶）移除后插入位 = (count-1) - over */
  const moveLayer = (nodeId: string, over: number, originIndex: number) => {
    if (over === originIndex) return; // 原位不 dispatch，避免空历史
    const toIndex = displayIds.length - 1 - over;
    dispatch({ steps: [{ kind: 'moveNodes', pageId: page.id, ids: [nodeId], toIndex }], label: '移动图层' });
  };

  const onRowPointerDown = (e: React.PointerEvent<HTMLDivElement>, node: ShapeNode, displayIndex: number) => {
    if (e.button !== 0 || renamingId !== null) return;
    // 行尾按钮区域不启动拖拽（其 click 已 stopPropagation，这里拦 pointerdown）
    if ((e.target as HTMLElement).closest('button')) return;
    gestureRef.current = { nodeId: node.id, startY: e.clientY, originIndex: displayIndex, over: displayIndex, active: false };
    // 捕获指针：拖出行外仍持续收到 move/up（happy-dom 等环境不支持时静默降级为 window 监听）
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* 环境不支持 pointer capture 时由 window 监听兜底 */
    }
  };

  // window 级 move/up/cancel：手势状态全走 ref，仅激活后 setDrag 驱动让位渲染
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g) return;
      const dy = e.clientY - g.startY;
      if (!g.active) {
        if (Math.abs(dy) < DRAG_THRESHOLD) return;
        g.active = true;
      }
      // 固定行高：被拖行中线 = 原槽中线 + dy；over = 中线在其上方的其余行数
      const center = g.originIndex * ROW_H + ROW_H / 2 + dy;
      const count = currentPage(api.getState().state).nodeOrder.length;
      let over = 0;
      for (let j = 0; j < count; j++) {
        if (j !== g.originIndex && j * ROW_H + ROW_H / 2 < center) over++;
      }
      g.over = over;
      setDrag({ nodeId: g.nodeId, dy, over, origin: g.originIndex });
    };
    const finish = (commit: boolean) => {
      const g = gestureRef.current;
      gestureRef.current = null;
      if (!g?.active) return;
      setDrag(null);
      suppressClickRef.current = true;
      if (commit) moveLayer(g.nodeId, g.over, g.originIndex);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    // moveLayer 依赖 dispatch/displayIds（现读现算）；count 经 api.getState() 现读
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, dispatch, displayIds]);

  return (
    <div data-testid="layer-panel" className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto py-1">
      {displayIds.length === 0 && (
        <div data-testid="layer-empty" className="px-4 py-6 text-center" style={{ color: 'var(--text-secondary)' }}>
          <p className="text-body">无图层</p>
          <p className="mt-1 text-caption">从「形状」拖到画布</p>
        </div>
      )}
      {displayIds.map((id, i) => {
        const node = page.nodes[id];
        if (!node) return null; // 防御：nodeOrder 与 nodes 不一致时跳过（正常流程不变）
        return (
          <LayerRow
            key={id}
            node={node}
            selected={selection.nodeIds.includes(id)}
            renaming={renamingId === id}
            drag={drag?.nodeId === id ? drag : null}
            shiftY={drag && drag.nodeId !== id ? shiftFor(drag, i) : 0}
            onPointerDown={(e) => onRowPointerDown(e, node, i)}
            onSelect={(shiftKey) => selectNode(id, shiftKey)}
            onStartRename={() => setRenamingId(id)}
            onCommitRename={(name) => commitRename(node, name)}
            onCancelRename={() => setRenamingId(null)}
            onToggleHidden={() => toggleHidden(node)}
            onToggleLocked={() => toggleLocked(node)}
          />
        );
      })}
    </div>
  );
}
